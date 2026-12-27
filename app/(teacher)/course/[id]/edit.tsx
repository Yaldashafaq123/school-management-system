/* eslint-disable react-hooks/set-state-in-effect */

import { Header } from "@/components/Header";
import { Colors } from "@/constants/Colors";
import {
  Lesson,
  resolveMediaUrl,
  teacherCoursesApi,
} from "@/src/config/teacherCoursesApi";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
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

interface Subject {
  id: number;
  name: string;
}

type LessonModalTab = "lesson" | "homework" | "exam";

interface Question {
  id?: number;
  text: string;
  type: "MCQ" | "SHORT";
  options: string[];
  answer: string;
  marks: number;
}

// ── media helpers (module level) ──
const isLocalUri = (uri?: string | null) =>
  !!uri && /^(file|content|ph|blob|data|assets-library):/i.test(uri.trim());

/** What the backend accepts: "/uploads/x", "uploads/x" (fixed), or https://... */
const normalizeMediaForBackend = (
  raw: string | null | undefined,
): string | undefined => {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (isLocalUri(trimmed)) return undefined;

  if (
    /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|0\.0\.0\.0)(:\d+)?/i.test(
      trimmed,
    )
  ) {
    const path = trimmed.replace(/^https?:\/\/[^/]+/i, "");
    return path.startsWith("/") ? path : undefined;
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/uploads/")) return trimmed;
  if (/^uploads\//i.test(trimmed)) return `/${trimmed}`;
  return undefined;
};

/** What to show in <Image>: local previews as-is, server paths made absolute */
const displayUri = (u?: string | null) => {
  if (!u) return "";
  return isLocalUri(u) ? u : resolveMediaUrl(u);
};

export default function EditCourse() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingLesson, setSavingLesson] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadingLessonThumb, setUploadingLessonThumb] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);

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
  const [showLessonModal, setShowLessonModal] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [lessonForm, setLessonForm] = useState({
    title: "",
    description: "",
    videoUrl: "",
    duration: "",
    is_free: false,
    order: 1,
    thumbnail: "",
  });

  const [modalTab, setModalTab] = useState<LessonModalTab>("lesson");

  // Homework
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

  // Exam
  const [enableExam, setEnableExam] = useState(false);
  const [existingExamId, setExistingExamId] = useState<number | null>(null);
  const [examForm, setExamForm] = useState({
    title: "",
    description: "",
    duration: "30",
    isPublished: false,
  });
  const [questions, setQuestions] = useState<Question[]>([]);

  const fetchCourseLessons = useCallback(async () => {
    try {
      const response = await teacherCoursesApi.getCourseLessons(Number(id));
      if (response.success) {
        setLessons(response.data || []);
      }
    } catch {
      // Silently fail
    }
  }, [id]);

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
          capacity: "",
          schedule: course.schedule || "",
          thumbnail: course.thumbnail_url || "",
          classId: course.class_id,
          is_active: course.is_active,
          objectives: course.objectives?.map((obj) => obj.text) || [],
          requirements: course.requirements?.map((req) => req.text) || [],
        });
        setImage(course.thumbnail_url || null);

        await fetchCourseLessons();
      }
    } catch {
      Alert.alert("خطا", "مشکلی در دریافت اطلاعات دوره پیش آمد.");
    } finally {
      setLoading(false);
    }
  }, [id, fetchCourseLessons]);

  const fetchSubjects = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem("auth_token");
      const subjectsResponse = await fetch(
        `${process.env.EXPO_PUBLIC_API_URL}/teacher/subjects`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );
      const subjectsData = await subjectsResponse.json();
      setSubjects(subjectsData.data || []);
    } catch {
      // Silently fail
    }
  }, []);

  useEffect(() => {
    fetchCourseData();
    fetchSubjects();
  }, [fetchCourseData, fetchSubjects]);

  // ── course image: only keep the picked local file in `image`;
  //    it is uploaded when the course is saved ──
  const handleImagePick = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("خطا", "دسترسی به گالری داده نشد.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["image"] as any,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
      });

      if (!result.canceled) {
        setImage(result.assets[0].uri);
      }
    } catch {
      Alert.alert("خطا", "مشکلی در انتخاب تصویر پیش آمد.");
    }
  };

  // ---------- Lesson Video / Thumbnail Pickers ----------
  const handlePickLessonVideo = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("خطا", "دسترسی به گالری داده نشد.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["video"] as any,
        allowsEditing: true,
        quality: 0.9,
      });

      if (!result.canceled) {
        const asset = result.assets[0];
        setLessonForm((prev) => ({ ...prev, videoUrl: asset.uri }));
      }
    } catch {
      Alert.alert("خطا", "مشکلی در انتخاب ویدیو پیش آمد.");
    }
  };

  const handlePickLessonThumbnail = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("خطا", "دسترسی به گالری داده نشد.");
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["image"] as any,
        allowsEditing: true,
        aspect: [16, 9],
        quality: 0.8,
      });

      if (!result.canceled) {
        setLessonForm((prev) => ({ ...prev, thumbnail: result.assets[0].uri }));
      }
    } catch {
      Alert.alert("خطا", "مشکلی در انتخاب تصویر پیش آمد.");
    }
  };

  const uploadLessonVideo = async (
    localUri: string,
  ): Promise<string | null> => {
    try {
      setUploadingVideo(true);
      const res = await teacherCoursesApi.uploadVideo(localUri);
      if (!res.success || !res.url) throw new Error("NO_URL");
      return res.url;
    } catch (e: any) {
      const msg = e?.message || "unknown";
      console.error("Video upload error:", msg);
      Alert.alert(
        "آپلود ویدیو ناموفق بود",
        `درس ذخیره نشد. دوباره تلاش کنید یا ویدیو را حذف کنید.\n\n${msg}`,
      );
      return null;
    } finally {
      setUploadingVideo(false);
    }
  };

  const uploadLessonThumbnail = async (
    localUri: string,
  ): Promise<string | null> => {
    try {
      setUploadingLessonThumb(true);
      const res = await teacherCoursesApi.uploadImage(localUri);
      if (!res.success || !res.url) throw new Error("NO_URL");
      return res.url;
    } catch (e: any) {
      const msg = e?.message || "unknown";
      console.error("Thumbnail upload error:", msg);
      Alert.alert(
        "آپلود تصویر ناموفق بود",
        `درس ذخیره نشد. دوباره تلاش کنید یا تصویر را حذف کنید.\n\n${msg}`,
      );
      return null;
    } finally {
      setUploadingLessonThumb(false);
    }
  };

  // ---------- Lesson Management ----------
  const resetHomeworkAndExam = () => {
    setEnableHomework(false);
    setExistingHomeworkId(null);
    setHwForm({
      title: "",
      description: "",
      dueDate: "",
      maxPoints: "20",
      isPublished: true,
    });
    setEnableExam(false);
    setExistingExamId(null);
    setExamForm({
      title: "",
      description: "",
      duration: "30",
      isPublished: false,
    });
    setQuestions([]);
  };

  const handleAddLesson = () => {
    setEditingLesson(null);
    const maxOrder = lessons.reduce((m, l) => Math.max(m, l.order || 0), 0);
    setLessonForm({
      title: "",
      description: "",
      videoUrl: "",
      duration: "",
      is_free: false,
      order: maxOrder + 1,
      thumbnail: "",
    });
    setModalTab("lesson");
    resetHomeworkAndExam();
    setShowLessonModal(true);
  };

  const handleEditLesson = async (lesson: Lesson) => {
    if (!lesson.id) return;

    // The lesson LIST has no homework/exam, so load the full details first
    let full: any = null;
    try {
      const res = await teacherCoursesApi.getLessonDetails(lesson.id);
      if (res.success && res.data) full = res.data;
    } catch (e: any) {
      console.error("getLessonDetails failed:", e?.message);
    }
    if (!full) {
      Alert.alert("خطا", "بارگذاری اطلاعات درس ناموفق بود. دوباره تلاش کنید.");
      return;
    }

    setEditingLesson(full as Lesson);
    setLessonForm({
      title: full.title || "",
      description: full.description || "",
      videoUrl: full.videoUrl || "",
      duration: full.duration?.toString() || "",
      is_free: !!full.isFree,
      order: full.order ?? 1,
      thumbnail: full.thumbnail || "",
    });
    setModalTab("lesson");

    const hw = Array.isArray(full.Assignment) ? full.Assignment[0] : null;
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
    } else {
      setEnableHomework(false);
      setExistingHomeworkId(null);
      setHwForm({
        title: "",
        description: "",
        dueDate: "",
        maxPoints: "20",
        isPublished: true,
      });
    }

    const ex = Array.isArray(full.LessonExam) ? full.LessonExam[0] : null;
    if (ex) {
      setEnableExam(true);
      setExistingExamId(ex.id);
      setExamForm({
        title: ex.title || "",
        description: ex.description || "",
        duration: ex.duration?.toString() || "30",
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
    } else {
      setEnableExam(false);
      setExistingExamId(null);
      setExamForm({
        title: "",
        description: "",
        duration: "30",
        isPublished: false,
      });
      setQuestions([]);
    }

    setShowLessonModal(true);
  };

  const handleDeleteLesson = async (lessonId: number) => {
    Alert.alert("حذف درس", "آیا از حذف این درس اطمینان دارید؟", [
      { text: "لغو", style: "cancel" },
      {
        text: "حذف",
        style: "destructive",
        onPress: async () => {
          try {
            const response = await teacherCoursesApi.deleteLesson(lessonId);
            if (response.success) {
              setLessons((prev) => prev.filter((l) => l.id !== lessonId));
              Alert.alert("موفقیت", "درس با موفقیت حذف شد.");
            }
          } catch {
            Alert.alert("خطا", "مشکلی در حذف درس پیش آمد.");
          }
        },
      },
    ]);
  };

  // ── Question helpers ──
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

  // Keeps the correct answer in sync when its option text is edited
  const updateOption = (qIdx: number, oIdx: number, value: string) => {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const opts = [...q.options];
        const wasCorrect = q.answer !== "" && q.answer === opts[oIdx];
        opts[oIdx] = value;
        return { ...q, options: opts, answer: wasCorrect ? value : q.answer };
      }),
    );
  };

  const removeQuestion = (idx: number) => {
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const validateHomework = (): string | null => {
    if (!hwForm.title.trim()) return "عنوان کارخانگی الزامی است";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(hwForm.dueDate.trim())) {
      return "تاریخ تحویل را به شکل YYYY-MM-DD (میلادی) وارد کنید";
    }
    const year = Number(hwForm.dueDate.slice(0, 4));
    if (year < 2000 || year > 2100) {
      return "سال تاریخ تحویل باید میلادی باشد (مثال: 2026-03-15)";
    }
    return null;
  };

  const validateExam = (): string | null => {
    if (!examForm.title.trim()) return "عنوان آزمون الزامی است";
    const valid = questions.filter((q) => q.text.trim());
    if (valid.length === 0) return "حداقل یک سوال اضافه کنید";
    if (!(parseInt(examForm.duration) > 0))
      return "مدت آزمون باید بیشتر از صفر باشد";

    for (let i = 0; i < valid.length; i++) {
      const q = valid[i];
      const n = i + 1;
      if (!(q.marks > 0)) return `نمره سوال ${n} نامعتبر است`;
      if (q.type === "MCQ") {
        const opts = q.options.map((o) => o.trim()).filter(Boolean);
        if (opts.length < 2) return `سوال ${n}: حداقل دو گزینه لازم است`;
        if (new Set(opts).size !== opts.length)
          return `سوال ${n}: گزینه‌ها تکراری هستند`;
        if (!q.answer.trim() || !opts.includes(q.answer.trim())) {
          return `سوال ${n}: پاسخ صحیح را انتخاب کنید`;
        }
      }
    }
    return null;
  };

  const handleSaveLesson = async () => {
    if (savingLesson) return;

    if (!lessonForm.title.trim()) {
      Alert.alert("خطا", "عنوان درس الزامی است.");
      return;
    }
    const durationNum = lessonForm.duration ? parseInt(lessonForm.duration) : 0;
    if (lessonForm.duration && isNaN(durationNum)) {
      Alert.alert("خطا", "مدت زمان باید یک عدد باشد");
      return;
    }
    if (enableHomework) {
      const err = validateHomework();
      if (err) {
        setModalTab("homework");
        Alert.alert("خطا", err);
        return;
      }
    }
    if (enableExam) {
      const err = validateExam();
      if (err) {
        setModalTab("exam");
        Alert.alert("خطا", err);
        return;
      }
    }

    setSavingLesson(true);
    const problems: string[] = [];
    const notices: string[] = [];

    try {
      // ── 1) VIDEO (optional) ──
      let finalVideoUrl: string | null = lessonForm.videoUrl.trim() || null;
      if (finalVideoUrl && isLocalUri(finalVideoUrl)) {
        const uploaded = await uploadLessonVideo(finalVideoUrl);
        if (!uploaded) return; // upload failed: stop (never wipe the old value)
        finalVideoUrl = uploaded;
      }
      const cleanVideo = normalizeMediaForBackend(finalVideoUrl);
      if (finalVideoUrl && !cleanVideo) {
        setModalTab("lesson");
        Alert.alert(
          "خطا",
          "آدرس ویدیو معتبر نیست. لینک باید با http:// یا https:// شروع شود.",
        );
        return;
      }

      // ── 2) PICTURE (optional) ──
      let finalThumb: string | null = lessonForm.thumbnail.trim() || null;
      if (finalThumb && isLocalUri(finalThumb)) {
        const uploaded = await uploadLessonThumbnail(finalThumb);
        if (!uploaded) return;
        finalThumb = uploaded;
      }
      const cleanThumb = normalizeMediaForBackend(finalThumb);
      if (finalThumb && !cleanThumb) {
        setModalTab("lesson");
        Alert.alert(
          "خطا",
          "آدرس تصویر معتبر نیست؛ تصویر را دوباره انتخاب کنید.",
        );
        return;
      }

      const lessonData: any = {
        title: lessonForm.title.trim(),
        description: lessonForm.description,
        videoUrl: cleanVideo || "", // "" = no video
        thumbnail: cleanThumb || "", // "" = no picture (removes an old one)
        duration: durationNum,
        isFree: lessonForm.is_free,
        order: lessonForm.order,
      };

      // ── 3) SAVE LESSON (update if it already exists, even if just created) ──
      let savedLessonId: number | null = editingLesson?.id ?? null;

      if (savedLessonId) {
        const response = await teacherCoursesApi.updateLesson(
          savedLessonId,
          lessonData,
        );
        if (!response.success) {
          Alert.alert("خطا", response.message || "به‌روزرسانی درس ناموفق بود");
          return;
        }
        const idNow = savedLessonId;
        setLessons((prev) =>
          prev.map((l) =>
            l.id === idNow ? { ...l, ...(response.data || lessonData) } : l,
          ),
        );
      } else {
        const response = await teacherCoursesApi.createLesson(Number(id), {
          ...lessonData,
          course_id: Number(id),
        });
        if (!response.success || !response.data?.id) {
          Alert.alert("خطا", response.message || "ایجاد درس ناموفق بود");
          return;
        }
        savedLessonId = response.data.id as number;
        setLessons((prev) => [...prev, response.data]);
        setEditingLesson(response.data); // a retry will UPDATE, not duplicate
      }

      // ── 4) HOMEWORK ──
      try {
        if (enableHomework) {
          const hwPayload = {
            title: hwForm.title.trim(),
            description: hwForm.description,
            dueDate: hwForm.dueDate.trim(),
            max_points: parseInt(hwForm.maxPoints) || 20,
            is_published: hwForm.isPublished,
          };
          const hwRes = existingHomeworkId
            ? await teacherCoursesApi.updateAssignment(
                existingHomeworkId,
                hwPayload,
              )
            : await teacherCoursesApi.createAssignment(savedLessonId, {
                ...hwPayload,
                instructions: "",
                courseId: Number(id),
                lessonId: savedLessonId,
                notify_students: false,
              });
          if (!hwRes.success) {
            problems.push("کارخانگی");
          } else if (!existingHomeworkId && hwRes.data?.id) {
            setExistingHomeworkId(hwRes.data.id);
          }
        } else if (existingHomeworkId) {
          // switched off: hide from students, keep submissions
          const r = await teacherCoursesApi.updateAssignment(
            existingHomeworkId,
            { is_published: false },
          );
          if (!r.success) problems.push("کارخانگی");
        }
      } catch (e: any) {
        console.error("Homework save failed:", e?.message);
        problems.push(`کارخانگی (${e?.message || "خطا"})`);
      }

      // ── 5) EXAM ──
      try {
        if (enableExam) {
          const built = questions
            .filter((q) => q.text.trim())
            .map((q) => ({
              text: q.text.trim(),
              type: q.type,
              options:
                q.type === "MCQ"
                  ? q.options.map((o) => o.trim()).filter(Boolean)
                  : [],
              answer: q.answer.trim(),
              marks: q.marks,
            }));
          const totalMarks = built.reduce((s, q) => s + q.marks, 0);

          const payload = {
            title: examForm.title.trim(),
            description: examForm.description,
            duration: parseInt(examForm.duration) || 0,
            totalMarks,
            isPublished: examForm.isPublished,
            questions: built,
          };

          const exRes = existingExamId
            ? await teacherCoursesApi.updateLessonExam(existingExamId, payload)
            : await teacherCoursesApi.createLessonExam(savedLessonId, payload);

          if (!exRes.success) {
            problems.push("آزمون");
          } else {
            if (!existingExamId && exRes.data?.id)
              setExistingExamId(exRes.data.id);
            if ((exRes as any).questionsLocked) {
              notices.push(
                "سوالات آزمون تغییر نکرد چون دانش‌آموزان در آن شرکت کرده‌اند؛ سایر تغییرات ذخیره شد.",
              );
            }
          }
        } else if (existingExamId) {
          // switched off: unpublish, keep student results
          const r = await teacherCoursesApi.updateLessonExam(existingExamId, {
            isPublished: false,
          });
          if (!r.success) problems.push("آزمون");
        }
      } catch (e: any) {
        console.error("Exam save failed:", e?.message);
        problems.push(`آزمون (${e?.message || "خطا"})`);
      }

      if (problems.length > 0) {
        // keep the dialog open: the lesson IS saved, Save again retries the rest
        Alert.alert(
          "هشدار",
          `درس ذخیره شد اما این بخش‌ها ذخیره نشدند: ${problems.join("، ")}\n\nدوباره «ذخیره» را بزنید.`,
        );
        return;
      }

      Alert.alert(
        "موفقیت",
        (editingLesson ? "درس با موفقیت ویرایش شد." : "درس جدید اضافه شد.") +
          (notices.length ? `\n\n${notices.join("\n")}` : ""),
      );
      setShowLessonModal(false);
      setEditingLesson(null);
      fetchCourseLessons();
    } catch (error: any) {
      console.error("Error saving lesson:", error?.message || error);
      Alert.alert("خطا", error?.message || "مشکلی در ذخیره درس پیش آمد.");
    } finally {
      setSavingLesson(false);
    }
  };

  const handleAddItem = (type: "objectives" | "requirements") => {
    setFormData({
      ...formData,
      [type]: [...formData[type], ""],
    });
  };

  const handleUpdateItem = (
    type: "objectives" | "requirements",
    index: number,
    value: string,
  ) => {
    const newItems = [...formData[type]];
    newItems[index] = value;
    setFormData({ ...formData, [type]: newItems });
  };

  const handleRemoveItem = (
    type: "objectives" | "requirements",
    index: number,
  ) => {
    const newItems = formData[type].filter((_, i) => i !== index);
    setFormData({ ...formData, [type]: newItems });
  };

  const validateForm = () => {
    if (!formData.title.trim()) {
      Alert.alert("خطا", "عنوان دوره الزامی است.");
      return false;
    }
    if (!formData.description.trim()) {
      Alert.alert("خطا", "توضیحات دوره الزامی است.");
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    setSaving(true);

    try {
      let thumbnailUrl = formData.thumbnail; // existing server value
      if (image && isLocalUri(image)) {
        setUploadingImage(true);
        try {
          const uploaded = await teacherCoursesApi.uploadImage(image);
          thumbnailUrl = uploaded.url;
        } catch (e: any) {
          Alert.alert(
            "آپلود تصویر دوره ناموفق بود",
            `دوره بدون تغییر تصویر ذخیره می‌شود.\n\n${e?.message || ""}`,
          );
        }
      }

      const cleanCourseThumb = normalizeMediaForBackend(thumbnailUrl);

      const updateData: any = {
        title: formData.title,
        description: formData.description,
        subject: formData.subject,
        duration: parseInt(formData.duration) || 0,
        schedule: formData.schedule,
        capacity: formData.capacity ? parseInt(formData.capacity) : undefined,
        classId: formData.classId,
        is_active: formData.is_active,
        objectives: formData.objectives
          .filter((obj) => obj.trim() !== "")
          .map((text) => ({ text })),
        requirements: formData.requirements
          .filter((req) => req.trim() !== "")
          .map((text) => ({ text })),
      };
      if (cleanCourseThumb) updateData.thumbnail = cleanCourseThumb;

      const response = await teacherCoursesApi.updateCourse(
        Number(id),
        updateData,
      );

      if (response.success) {
        Alert.alert("موفقیت", "تغییرات دوره با موفقیت ذخیره شد!", [
          { text: "باشه", onPress: () => router.back() },
        ]);
      } else {
        Alert.alert("خطا", (response as any).message || "ذخیره ناموفق بود");
      }
    } catch (error: any) {
      console.error("Error updating course:", error);
      Alert.alert("خطا", error?.message || "مشکلی در ذخیره تغییرات پیش آمد.");
    } finally {
      setUploadingImage(false);
      setSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      "حذف دوره",
      "آیا از حذف این دوره اطمینان دارید؟ این عمل قابل بازگشت نیست.",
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
                router.push("/(teacher)/courses");
              }
            } catch {
              Alert.alert("خطا", "مشکلی در حذف دوره پیش آمد.");
            }
          },
        },
      ],
    );
  };

  const computedTotalMarks = questions.reduce((s, q) => s + (q.marks || 0), 0);
  const lessonBusy = savingLesson || uploadingVideo || uploadingLessonThumb;

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <Header title="ویرایش دوره" showBack />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>
            در حال بارگذاری اطلاعات دوره...
          </Text>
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
              onPress={handleAddLesson}
              style={styles.headerButton}
            >
              <Ionicons name="add-circle" size={24} color={Colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleDelete}
              style={styles.headerButton}
            >
              <Ionicons name="trash-outline" size={24} color={Colors.danger} />
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Course Image */}
        <View style={styles.imageSection}>
          <Text style={styles.sectionTitle}>تصویر دوره</Text>
          <TouchableOpacity
            style={styles.imagePicker}
            onPress={handleImagePick}
          >
            {image ? (
              <Image
                source={{ uri: displayUri(image) }}
                style={styles.selectedImage}
              />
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

        {/* Lessons Management */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>درس‌های دوره</Text>
            <TouchableOpacity
              style={styles.addButton}
              onPress={handleAddLesson}
            >
              <Ionicons name="add" size={20} color="#fff" />
              <Text style={styles.addButtonText}>درس جدید</Text>
            </TouchableOpacity>
          </View>

          {lessons.length === 0 ? (
            <View style={styles.emptyLessons}>
              <Ionicons
                name="play-circle-outline"
                size={60}
                color={Colors.textSecondary}
              />
              <Text style={styles.emptyLessonsText}>
                هنوز درسی اضافه نکرده‌اید
              </Text>
              <Text style={styles.emptyLessonsSubtext}>
                هر درس می‌تواند تصویر و ویدیو داشته باشد، یا فقط متن باشد
              </Text>
              <TouchableOpacity
                style={styles.addFirstButton}
                onPress={handleAddLesson}
              >
                <Text style={styles.addFirstButtonText}>
                  اضافه کردن اولین درس
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.lessonsContainer}>
              <Text style={styles.lessonsCount}>
                {lessons.length} درس ({lessons.filter((l) => l.isFree).length}{" "}
                رایگان)
              </Text>

              {[...lessons]
                .sort((a, b) => (a.order || 0) - (b.order || 0))
                .map((lesson, index) => (
                  <View key={lesson.id || index} style={styles.lessonItem}>
                    {lesson.thumbnail ? (
                      <Image
                        source={{ uri: displayUri(lesson.thumbnail) }}
                        style={styles.lessonThumb}
                      />
                    ) : (
                      <View
                        style={[
                          styles.lessonThumb,
                          styles.lessonThumbPlaceholder,
                        ]}
                      >
                        <Ionicons
                          name={
                            lesson.videoUrl
                              ? "videocam-outline"
                              : "document-text-outline"
                          }
                          size={24}
                          color={Colors.textSecondary}
                        />
                      </View>
                    )}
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

                      <Text style={styles.lessonDescription} numberOfLines={2}>
                        {lesson.description || "بدون توضیحات"}
                      </Text>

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
                          {!lesson.videoUrl && (
                            <>
                              <Ionicons
                                name="alert-circle-outline"
                                size={14}
                                color={Colors.textSecondary}
                                style={{ marginLeft: 8 }}
                              />
                              <Text style={styles.lessonMetaText}>
                                بدون ویدیو
                              </Text>
                            </>
                          )}
                        </View>

                        <View style={styles.lessonActions}>
                          <TouchableOpacity
                            style={styles.lessonAction}
                            onPress={() => handleEditLesson(lesson)}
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

        {/* Basic Information */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>اطلاعات اصلی</Text>

          <View style={styles.formGroup}>
            <Text style={styles.label}>عنوان دوره *</Text>
            <TextInput
              style={styles.input}
              placeholder="مثال: ریاضی پایه هفتم"
              placeholderTextColor={Colors.textSecondary}
              value={formData.title}
              onChangeText={(text) =>
                setFormData((prev) => ({ ...prev, title: text }))
              }
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>توضیحات دوره *</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="توضیحات کامل دوره را وارد کنید..."
              placeholderTextColor={Colors.textSecondary}
              value={formData.description}
              onChangeText={(text) =>
                setFormData((prev) => ({ ...prev, description: text }))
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
                {subjects.map((subject) => (
                  <TouchableOpacity
                    key={subject.id}
                    style={[
                      styles.chip,
                      formData.subject === subject.name && styles.chipSelected,
                    ]}
                    onPress={() =>
                      setFormData((prev) => ({
                        ...prev,
                        subject: subject.name,
                      }))
                    }
                  >
                    <Text
                      style={[
                        styles.chipText,
                        formData.subject === subject.name &&
                          styles.chipTextSelected,
                      ]}
                    >
                      {subject.name}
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
              placeholder="مثال: ۲۰"
              placeholderTextColor={Colors.textSecondary}
              value={formData.duration}
              onChangeText={(text) =>
                setFormData((prev) => ({ ...prev, duration: text }))
              }
              keyboardType="numeric"
            />
          </View>
        </View>

        {/* Course Content */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>محتوای دوره</Text>

          <View style={styles.formGroup}>
            <Text style={styles.label}>اهداف یادگیری</Text>
            {formData.objectives.map((objective, index) => (
              <View key={index} style={styles.listItem}>
                <TextInput
                  style={[styles.input, styles.listInput]}
                  value={objective}
                  onChangeText={(text) =>
                    handleUpdateItem("objectives", index, text)
                  }
                  placeholder={`هدف ${index + 1}`}
                  placeholderTextColor={Colors.textSecondary}
                />
                {formData.objectives.length > 1 && (
                  <TouchableOpacity
                    style={styles.removeItemButton}
                    onPress={() => handleRemoveItem("objectives", index)}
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
              <Ionicons name="add" size={20} color={Colors.primary} />
              <Text style={styles.addItemText}>افزودن هدف یادگیری</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>پیش‌نیازها</Text>
            {formData.requirements.map((requirement, index) => (
              <View key={index} style={styles.listItem}>
                <TextInput
                  style={[styles.input, styles.listInput]}
                  value={requirement}
                  onChangeText={(text) =>
                    handleUpdateItem("requirements", index, text)
                  }
                  placeholder={`پیش‌نیاز ${index + 1}`}
                  placeholderTextColor={Colors.textSecondary}
                />
                {formData.requirements.length > 1 && (
                  <TouchableOpacity
                    style={styles.removeItemButton}
                    onPress={() => handleRemoveItem("requirements", index)}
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
              <Ionicons name="add" size={20} color={Colors.primary} />
              <Text style={styles.addItemText}>افزودن پیش‌نیاز</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Settings */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>تنظیمات</Text>
          <View style={styles.toggleGroup}>
            <View style={styles.toggleRow}>
              <Text style={styles.toggleLabel}>فعال‌سازی دوره</Text>
              <Switch
                value={formData.is_active}
                onValueChange={(value) =>
                  setFormData((prev) => ({ ...prev, is_active: value }))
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
            disabled={saving}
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
            {saving || uploadingImage ? (
              <>
                <ActivityIndicator size="small" color="#fff" />
                <Text style={styles.submitButtonText}>
                  {uploadingImage ? "در حال آپلود..." : "در حال ذخیره..."}
                </Text>
              </>
            ) : (
              <>
                <Ionicons name="save" size={20} color="#fff" />
                <Text style={styles.submitButtonText}>ذخیره تغییرات</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.spacer} />
      </ScrollView>

      {/* Lesson Modal with 3 tabs */}
      <Modal
        visible={showLessonModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowLessonModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingLesson ? "ویرایش درس" : "درس جدید"}
              </Text>
              <TouchableOpacity onPress={() => setShowLessonModal(false)}>
                <Ionicons name="close" size={24} color={Colors.text} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalTabs}>
              <ModalTabBtn
                icon="play-circle"
                label="درس"
                active={modalTab === "lesson"}
                onPress={() => setModalTab("lesson")}
              />
              <ModalTabBtn
                icon="document-text"
                label="کارخانگی"
                active={modalTab === "homework"}
                onPress={() => setModalTab("homework")}
                badge={enableHomework ? "✓" : undefined}
              />
              <ModalTabBtn
                icon="clipboard"
                label="آزمون"
                active={modalTab === "exam"}
                onPress={() => setModalTab("exam")}
                badge={enableExam ? "✓" : undefined}
              />
            </View>

            <ScrollView
              style={styles.modalBody}
              keyboardShouldPersistTaps="handled"
            >
              {/* LESSON TAB */}
              {modalTab === "lesson" && (
                <>
                  <View style={styles.modalFormGroup}>
                    <Text style={styles.modalLabel}>عنوان درس *</Text>
                    <TextInput
                      style={styles.modalInput}
                      placeholder="مثال: آشنایی با اعداد صحیح"
                      value={lessonForm.title}
                      onChangeText={(text) =>
                        setLessonForm((prev) => ({ ...prev, title: text }))
                      }
                    />
                  </View>

                  <View style={styles.modalFormGroup}>
                    <Text style={styles.modalLabel}>توضیحات</Text>
                    <TextInput
                      style={[styles.modalInput, styles.modalTextArea]}
                      placeholder="توضیحات کامل درس..."
                      value={lessonForm.description}
                      onChangeText={(text) =>
                        setLessonForm((prev) => ({
                          ...prev,
                          description: text,
                        }))
                      }
                      multiline
                      numberOfLines={3}
                      textAlignVertical="top"
                    />
                  </View>

                  {/* ── PICTURE (optional) ── */}
                  <View style={styles.modalFormGroup}>
                    <Text style={styles.modalLabel}>تصویر درس (اختیاری)</Text>

                    {lessonForm.thumbnail ? (
                      <View style={styles.thumbBox}>
                        <Image
                          source={{ uri: displayUri(lessonForm.thumbnail) }}
                          style={styles.lessonThumbPreview}
                        />
                        <View style={styles.thumbActions}>
                          <TouchableOpacity
                            style={styles.thumbBtn}
                            onPress={handlePickLessonThumbnail}
                            disabled={uploadingLessonThumb}
                          >
                            <Ionicons
                              name="swap-horizontal"
                              size={16}
                              color={Colors.primary}
                            />
                            <Text style={styles.thumbBtnText}>تغییر تصویر</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[
                              styles.thumbBtn,
                              { borderColor: Colors.danger },
                            ]}
                            onPress={() =>
                              setLessonForm((prev) => ({
                                ...prev,
                                thumbnail: "",
                              }))
                            }
                          >
                            <Ionicons
                              name="trash"
                              size={16}
                              color={Colors.danger}
                            />
                            <Text
                              style={[
                                styles.thumbBtnText,
                                { color: Colors.danger },
                              ]}
                            >
                              حذف
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.uploadButton}
                        onPress={handlePickLessonThumbnail}
                        disabled={uploadingLessonThumb}
                      >
                        <Ionicons
                          name="image-outline"
                          size={20}
                          color={Colors.primary}
                        />
                        <Text style={styles.uploadButtonText}>
                          انتخاب تصویر
                        </Text>
                      </TouchableOpacity>
                    )}

                    {isLocalUri(lessonForm.thumbnail) && (
                      <View style={styles.localFileBadge}>
                        <Ionicons
                          name="checkmark-circle"
                          size={16}
                          color={Colors.success}
                        />
                        <Text style={styles.localFileText} numberOfLines={1}>
                          تصویر انتخاب شد (هنگام ذخیره آپلود می‌شود)
                        </Text>
                      </View>
                    )}
                    <Text style={styles.modalHint}>
                      دانش‌آموزان این تصویر را می‌بینند. اگر ویدیو ندارید، تصویر
                      به جای ویدیو نمایش داده می‌شود.
                    </Text>
                  </View>

                  {/* ── VIDEO (optional) ── */}
                  <View style={styles.modalFormGroup}>
                    <Text style={styles.modalLabel}>ویدیو درس (اختیاری)</Text>

                    <TouchableOpacity
                      style={styles.uploadButton}
                      onPress={handlePickLessonVideo}
                      disabled={uploadingVideo}
                    >
                      <Ionicons
                        name="cloud-upload-outline"
                        size={20}
                        color={Colors.primary}
                      />
                      <Text style={styles.uploadButtonText}>
                        {isLocalUri(lessonForm.videoUrl)
                          ? "تغییر ویدیو انتخاب‌شده"
                          : lessonForm.videoUrl
                            ? "تغییر ویدیو"
                            : "آپلود ویدیو از گالری"}
                      </Text>
                    </TouchableOpacity>

                    {isLocalUri(lessonForm.videoUrl) && (
                      <View style={styles.localFileBadge}>
                        <Ionicons
                          name="checkmark-circle"
                          size={16}
                          color={Colors.success}
                        />
                        <Text style={styles.localFileText} numberOfLines={1}>
                          ویدیو انتخاب شد (در زمان ذخیره آپلود می‌شود)
                        </Text>
                      </View>
                    )}

                    <Text style={styles.modalHint}>
                      یا لینک ویدیو را وارد کنید (اختیاری):
                    </Text>
                    <TextInput
                      style={styles.modalInput}
                      placeholder="https://example.com/video.mp4"
                      autoCapitalize="none"
                      value={
                        isLocalUri(lessonForm.videoUrl)
                          ? ""
                          : lessonForm.videoUrl
                      }
                      onChangeText={(text) =>
                        setLessonForm((prev) => ({ ...prev, videoUrl: text }))
                      }
                    />
                    {!!lessonForm.videoUrl && (
                      <TouchableOpacity
                        onPress={() =>
                          setLessonForm((prev) => ({ ...prev, videoUrl: "" }))
                        }
                        style={{ marginTop: 6 }}
                      >
                        <Text style={{ color: Colors.danger, fontSize: 12 }}>
                          حذف ویدیو
                        </Text>
                      </TouchableOpacity>
                    )}
                    <Text style={styles.modalHint}>
                      اگر ویدیو ندارید، خالی بگذارید — درس بدون ویدیو ذخیره
                      می‌شود
                    </Text>
                  </View>

                  <View style={styles.modalFormGroup}>
                    <Text style={styles.modalLabel}>مدت زمان (دقیقه)</Text>
                    <TextInput
                      style={styles.modalInput}
                      placeholder="مثال: 20"
                      placeholderTextColor={Colors.textSecondary}
                      value={lessonForm.duration}
                      onChangeText={(text) =>
                        setLessonForm((prev) => ({ ...prev, duration: text }))
                      }
                      keyboardType="numeric"
                    />
                    <Text style={styles.modalHint}>
                      مدت زمان درس را به دقیقه وارد کنید
                    </Text>
                  </View>

                  <View style={styles.modalFormGroup}>
                    <View style={styles.modalToggleRow}>
                      <Text style={styles.modalLabel}>درس رایگان</Text>
                      <Switch
                        value={lessonForm.is_free}
                        onValueChange={(value) =>
                          setLessonForm((prev) => ({ ...prev, is_free: value }))
                        }
                        trackColor={{ false: "#767577", true: Colors.success }}
                      />
                    </View>
                    <Text style={styles.modalHint}>
                      درس‌های رایگان برای همه قابل مشاهده هستند
                    </Text>
                  </View>

                  <View style={styles.modalFormGroup}>
                    <Text style={styles.modalLabel}>ترتیب درس</Text>
                    <TextInput
                      style={styles.modalInput}
                      placeholder="شماره ترتیب"
                      value={lessonForm.order.toString()}
                      onChangeText={(text) =>
                        setLessonForm((prev) => ({
                          ...prev,
                          order: parseInt(text) || 1,
                        }))
                      }
                      keyboardType="numeric"
                    />
                    <Text style={styles.modalHint}>
                      دانش‌آموزان درس‌ها را به این ترتیب مشاهده می‌کنند
                    </Text>
                  </View>
                </>
              )}

              {/* HOMEWORK TAB */}
              {modalTab === "homework" && (
                <>
                  <View style={styles.modalToggleRow}>
                    <Text style={styles.modalLabel}>کارخانگی برای این درس</Text>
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

                  {existingHomeworkId && !enableHomework && (
                    <Text style={styles.modalHint}>
                      با ذخیره، این کارخانگی از دید دانش‌آموزان پنهان می‌شود
                      (تحویل‌ها حذف نمی‌شوند).
                    </Text>
                  )}

                  {!enableHomework ? (
                    <View style={styles.modalEmptyState}>
                      <Ionicons
                        name="document-text-outline"
                        size={48}
                        color={Colors.textSecondary}
                      />
                      <Text style={styles.modalEmptyText}>
                        برای افزودن کارخانگی به این درس، سوئیچ بالا را روشن کنید
                      </Text>
                    </View>
                  ) : (
                    <>
                      <View style={styles.modalFormGroup}>
                        <Text style={styles.modalLabel}>عنوان کارخانگی *</Text>
                        <TextInput
                          style={styles.modalInput}
                          value={hwForm.title}
                          onChangeText={(t) =>
                            setHwForm((p) => ({ ...p, title: t }))
                          }
                          placeholder="مثال: تمرین فصل ۱"
                          textAlign="right"
                        />
                      </View>
                      <View style={styles.modalFormGroup}>
                        <Text style={styles.modalLabel}>توضیحات</Text>
                        <TextInput
                          style={[styles.modalInput, styles.modalTextArea]}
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
                        <View style={[styles.modalFormGroup, { flex: 1 }]}>
                          <Text style={styles.modalLabel}>تاریخ تحویل *</Text>
                          <TextInput
                            style={styles.modalInput}
                            value={hwForm.dueDate}
                            onChangeText={(t) =>
                              setHwForm((p) => ({ ...p, dueDate: t }))
                            }
                            placeholder="YYYY-MM-DD"
                            textAlign="right"
                          />
                          <Text style={styles.modalHint}>مثال: 2026-03-15</Text>
                        </View>
                        <View style={{ width: 12 }} />
                        <View style={[styles.modalFormGroup, { flex: 1 }]}>
                          <Text style={styles.modalLabel}>نمره کل</Text>
                          <TextInput
                            style={styles.modalInput}
                            value={hwForm.maxPoints}
                            onChangeText={(t) =>
                              setHwForm((p) => ({ ...p, maxPoints: t }))
                            }
                            keyboardType="numeric"
                            textAlign="right"
                          />
                        </View>
                      </View>
                      <View style={styles.modalToggleRow}>
                        <Text style={styles.modalLabel}>
                          انتشار برای دانش‌آموزان
                        </Text>
                        <Switch
                          value={hwForm.isPublished}
                          onValueChange={(v) =>
                            setHwForm((p) => ({ ...p, isPublished: v }))
                          }
                          trackColor={{
                            false: "#767577",
                            true: Colors.success,
                          }}
                        />
                      </View>
                    </>
                  )}
                </>
              )}

              {/* EXAM TAB */}
              {modalTab === "exam" && (
                <>
                  <View style={styles.modalToggleRow}>
                    <Text style={styles.modalLabel}>آزمون برای این درس</Text>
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

                  {existingExamId && !enableExam && (
                    <Text style={styles.modalHint}>
                      با ذخیره، این آزمون از دید دانش‌آموزان پنهان می‌شود (نتایج
                      حذف نمی‌شوند).
                    </Text>
                  )}

                  {!enableExam ? (
                    <View style={styles.modalEmptyState}>
                      <Ionicons
                        name="clipboard-outline"
                        size={48}
                        color={Colors.textSecondary}
                      />
                      <Text style={styles.modalEmptyText}>
                        برای افزودن آزمون، سوئیچ بالا را روشن کنید
                      </Text>
                    </View>
                  ) : (
                    <>
                      <View style={styles.modalFormGroup}>
                        <Text style={styles.modalLabel}>عنوان آزمون *</Text>
                        <TextInput
                          style={styles.modalInput}
                          value={examForm.title}
                          onChangeText={(t) =>
                            setExamForm((p) => ({ ...p, title: t }))
                          }
                          placeholder="مثال: آزمون فصل ۱"
                          textAlign="right"
                        />
                      </View>
                      <View style={styles.modalFormGroup}>
                        <Text style={styles.modalLabel}>توضیحات</Text>
                        <TextInput
                          style={[styles.modalInput, styles.modalTextArea]}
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
                        <View style={[styles.modalFormGroup, { flex: 1 }]}>
                          <Text style={styles.modalLabel}>مدت (دقیقه)</Text>
                          <TextInput
                            style={styles.modalInput}
                            value={examForm.duration}
                            onChangeText={(t) =>
                              setExamForm((p) => ({ ...p, duration: t }))
                            }
                            keyboardType="numeric"
                            textAlign="right"
                          />
                        </View>
                        <View style={{ width: 12 }} />
                        <View style={[styles.modalFormGroup, { flex: 1 }]}>
                          <Text style={styles.modalLabel}>
                            کل نمره (خودکار)
                          </Text>
                          <View style={[styles.modalInput, styles.readonlyBox]}>
                            <Text style={styles.readonlyText}>
                              {computedTotalMarks}
                            </Text>
                          </View>
                        </View>
                      </View>

                      <View style={styles.questionHeader}>
                        <Text style={styles.modalLabel}>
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
                        <View style={styles.modalEmptyState}>
                          <Ionicons
                            name="help-circle-outline"
                            size={40}
                            color={Colors.textSecondary}
                          />
                          <Text style={styles.modalEmptyText}>
                            هنوز سوالی اضافه نشده
                          </Text>
                        </View>
                      ) : (
                        questions.map((q, qIdx) => (
                          <View key={qIdx} style={styles.questionCard}>
                            <View style={styles.qHeader}>
                              <Text style={styles.qBadge}>
                                سوال {qIdx + 1} —{" "}
                                {q.type === "MCQ" ? "چندگزینه‌ای" : "تشریحی"}
                              </Text>
                              <TouchableOpacity
                                onPress={() => removeQuestion(qIdx)}
                              >
                                <Ionicons
                                  name="trash"
                                  size={18}
                                  color={Colors.danger}
                                />
                              </TouchableOpacity>
                            </View>

                            <TextInput
                              style={styles.modalInput}
                              value={q.text}
                              onChangeText={(t) =>
                                updateQuestion(qIdx, { text: t })
                              }
                              placeholder="متن سوال"
                              textAlign="right"
                            />

                            {q.type === "MCQ" && (
                              <>
                                <Text
                                  style={[styles.modalLabel, { marginTop: 8 }]}
                                >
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
                                      style={[styles.modalInput, { flex: 1 }]}
                                      value={opt}
                                      onChangeText={(t) =>
                                        updateOption(qIdx, oIdx, t)
                                      }
                                      placeholder={`گزینه ${oIdx + 1}`}
                                      textAlign="right"
                                    />
                                  </View>
                                ))}
                                <Text style={styles.modalHint}>
                                  دایره‌ی کنار گزینه، پاسخ صحیح را مشخص می‌کند
                                </Text>
                              </>
                            )}

                            {q.type === "SHORT" && (
                              <TextInput
                                style={[styles.modalInput, { marginTop: 8 }]}
                                value={q.answer}
                                onChangeText={(t) =>
                                  updateQuestion(qIdx, { answer: t })
                                }
                                placeholder="پاسخ صحیح (اختیاری)"
                                textAlign="right"
                              />
                            )}

                            <View style={styles.row}>
                              <Text style={styles.modalLabel}>
                                نمره این سوال
                              </Text>
                              <TextInput
                                style={[styles.modalInput, { width: 80 }]}
                                value={q.marks ? String(q.marks) : ""}
                                onChangeText={(t) =>
                                  updateQuestion(qIdx, {
                                    marks: t === "" ? 0 : Number(t) || 0,
                                  })
                                }
                                keyboardType="numeric"
                                textAlign="center"
                              />
                            </View>
                          </View>
                        ))
                      )}

                      <View style={styles.modalToggleRow}>
                        <Text style={styles.modalLabel}>انتشار آزمون</Text>
                        <Switch
                          value={examForm.isPublished}
                          onValueChange={(v) =>
                            setExamForm((p) => ({ ...p, isPublished: v }))
                          }
                          trackColor={{
                            false: "#767577",
                            true: Colors.success,
                          }}
                        />
                      </View>
                    </>
                  )}
                </>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.modalButton, styles.modalCancelButton]}
                onPress={() => setShowLessonModal(false)}
              >
                <Text style={styles.modalCancelButtonText}>لغو</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalButton,
                  styles.modalSaveButton,
                  lessonBusy && { opacity: 0.6 },
                ]}
                onPress={handleSaveLesson}
                disabled={lessonBusy}
              >
                {lessonBusy ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.modalSaveButtonText}>
                    {editingLesson ? "ذخیره" : "اضافه کردن"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function ModalTabBtn({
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
      style={[styles.modalTabBtn, active && styles.modalTabBtnActive]}
      onPress={onPress}
    >
      <Ionicons
        name={icon}
        size={16}
        color={active ? Colors.primary : Colors.textSecondary}
      />
      <Text
        style={[styles.modalTabText, active && styles.modalTabTextActive]}
        numberOfLines={1}
      >
        {label}
        {badge ? ` ${badge}` : ""}
      </Text>
    </TouchableOpacity>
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
  headerActions: { flexDirection: "row", gap: 16 },
  headerButton: { padding: 4 },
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
    height: 200,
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
  addButtonText: { color: "#fff", fontSize: 14, fontWeight: "bold" },
  emptyLessons: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyLessonsText: {
    fontSize: 16,
    color: Colors.text,
    marginTop: 16,
    marginBottom: 8,
  },
  emptyLessonsSubtext: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: "center",
    marginBottom: 24,
  },
  addFirstButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  addFirstButtonText: { color: "#fff", fontSize: 14, fontWeight: "bold" },
  lessonsContainer: { gap: 12 },
  lessonsCount: { fontSize: 14, color: Colors.textSecondary, marginBottom: 8 },
  lessonItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: "hidden",
  },
  lessonThumb: { width: 72, height: 72, resizeMode: "cover" },
  lessonThumbPlaceholder: {
    backgroundColor: "#e5e7eb",
    justifyContent: "center",
    alignItems: "center",
  },
  lessonContent: { flex: 1, padding: 12 },
  lessonHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
  },
  lessonOrder: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  lessonOrderText: { color: "#fff", fontSize: 12, fontWeight: "bold" },
  lessonTitle: { flex: 1, fontSize: 15, fontWeight: "600", color: Colors.text },
  freeBadge: {
    backgroundColor: "rgba(16, 185, 129, 0.1)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  freeBadgeText: { fontSize: 10, color: Colors.success, fontWeight: "bold" },
  lessonDescription: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginBottom: 12,
    lineHeight: 18,
  },
  lessonFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  lessonMeta: { flexDirection: "row", alignItems: "center", gap: 4 },
  lessonMetaText: { fontSize: 12, color: Colors.textSecondary },
  lessonActions: { flexDirection: "row", gap: 8 },
  lessonAction: { padding: 4 },
  formGroup: { marginBottom: 20 },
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
  toggleGroup: { marginBottom: 20 },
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
  spacer: { height: 80 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  modalContent: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    width: "100%",
    maxHeight: "90%",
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
  modalTitle: { fontSize: 18, fontWeight: "bold", color: Colors.text },
  modalTabs: {
    flexDirection: "row",
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  modalTabBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    gap: 6,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  modalTabBtnActive: { borderBottomColor: Colors.primary },
  modalTabText: { fontSize: 12, color: Colors.textSecondary },
  modalTabTextActive: { color: Colors.primary, fontWeight: "600" },
  modalBody: { padding: 16, maxHeight: 480 },
  modalFormGroup: { marginBottom: 20 },
  modalLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: Colors.text,
    marginBottom: 8,
  },
  modalInput: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 12,
    fontSize: 15,
    color: Colors.text,
    textAlign: "right",
  },
  modalTextArea: { minHeight: 80, textAlignVertical: "top" },
  readonlyBox: { justifyContent: "center", backgroundColor: Colors.background },
  readonlyText: { fontSize: 15, color: Colors.text, textAlign: "right" },
  modalHint: { fontSize: 11, color: Colors.textSecondary, marginTop: 4 },
  modalToggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  modalFooter: {
    flexDirection: "row",
    padding: 16,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  modalButton: { flex: 1, padding: 12, borderRadius: 8, alignItems: "center" },
  modalCancelButton: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalCancelButtonText: {
    fontSize: 14,
    color: Colors.text,
    fontWeight: "bold",
  },
  modalSaveButton: { backgroundColor: Colors.primary },
  modalSaveButtonText: { fontSize: 14, color: "#fff", fontWeight: "bold" },
  modalEmptyState: { alignItems: "center", paddingVertical: 24 },
  modalEmptyText: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: 10,
  },
  editBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 10,
    backgroundColor: "rgba(59,130,246,0.1)",
    borderRadius: 8,
    marginBottom: 12,
  },
  editBadgeText: {
    fontSize: 12,
    color: Colors.primary,
    fontWeight: "600",
  },
  row: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  questionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 8,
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
  uploadButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: 8,
    backgroundColor: "rgba(59, 130, 246, 0.08)",
    marginBottom: 8,
  },
  uploadButtonText: { fontSize: 14, color: Colors.primary, fontWeight: "600" },
  localFileBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: 8,
    backgroundColor: "rgba(16, 185, 129, 0.1)",
    borderRadius: 6,
    marginBottom: 8,
  },
  localFileText: { fontSize: 12, color: Colors.success, flex: 1 },
  thumbBox: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    overflow: "hidden",
    marginBottom: 8,
  },
  lessonThumbPreview: {
    width: "100%",
    height: 150,
    resizeMode: "cover",
    backgroundColor: Colors.border,
  },
  thumbActions: { flexDirection: "row", gap: 10, padding: 10 },
  thumbBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.primary,
    backgroundColor: Colors.background,
  },
  thumbBtnText: { fontSize: 13, fontWeight: "600", color: Colors.primary },
});
