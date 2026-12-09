/* eslint-disable react-hooks/set-state-in-effect */
// app/(student)/lessons/[id]/homework.tsx
import { Header } from "@/components/Header";
import { Colors } from "@/constants/Colors";
import {
  Homework,
  HomeworkFileInput,
  getLessonDetail,
  resolveMediaUrl,
  submitHomework,
} from "@/src/config/studentCoursesApi";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const MAX_FILE_BYTES = 50 * 1024 * 1024;

interface PickedFile extends HomeworkFileInput {
  size?: number;
}

function formatSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function submissionStatusLabel(status?: string): string {
  switch ((status || "").toUpperCase()) {
    case "GRADED":
      return "تصحیح شده";
    case "LATE":
      return "ارسال با تأخیر";
    case "SUBMITTED":
      return "ارسال شده";
    default:
      return status || "ارسال شده";
  }
}

export default function HomeworkScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string; assignmentId: string }>();
  const lessonId = Number(params.id);
  const assignmentId = Number(params.assignmentId);

  const [homework, setHomework] = useState<Homework | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [content, setContent] = useState("");
  const [file, setFile] = useState<PickedFile | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!lessonId || !assignmentId || Number.isNaN(lessonId) || Number.isNaN(assignmentId)) {
      setError("پارامترهای صفحه نامعتبر است");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const res = await getLessonDetail(lessonId);
    if (res.success && res.data) {
      const hw = (res.data.homework || []).find((h) => h.id === assignmentId);
      if (hw) {
        setHomework(hw);
      } else {
        const msg = "کارخانگی مورد نظر یافت نشد";
        setError(msg);
        Alert.alert("خطا", msg);
      }
    } else {
      const msg = res.message || "مشکلی در بارگذاری کارخانگی پیش آمد";
      setError(msg);
      Alert.alert("خطا", msg);
    }
    setLoading(false);
  }, [lessonId, assignmentId]);

  useEffect(() => {
    load();
  }, [load]);

  const pickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["image/*", "video/*", "audio/*", "application/pdf"],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets || result.assets.length === 0) return;
      const asset = result.assets[0];
      if (asset.size && asset.size > MAX_FILE_BYTES) {
        Alert.alert("خطا", "حجم فایل نباید بیشتر از ۵۰ مگابایت باشد");
        return;
      }
      setFile({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
        size: asset.size,
      });
    } catch (err: any) {
      Alert.alert("خطا", err?.message || "مشکلی در انتخاب فایل پیش آمد");
    }
  };

  const handleSubmit = async () => {
    if (!homework) return;
    if (!content.trim() && !file) {
      Alert.alert("خطا", "لطفاً متن یا فایلی برای ارسال انتخاب کنید");
      return;
    }
    setSubmitting(true);
    const res = await submitHomework(homework.id, {
      file: file ? { uri: file.uri, name: file.name, mimeType: file.mimeType } : null,
      content,
    });
    setSubmitting(false);

    if (res.success) {
      Alert.alert(
        "موفقیت",
        "کارخانگی شما با موفقیت ارسال شد",
        [{ text: "باشه", onPress: () => router.back() }],
        { cancelable: false },
      );
    } else {
      Alert.alert("خطا", res.message || "مشکلی در ارسال کارخانگی پیش آمد");
    }
  };

  const openFile = (url: string) => {
    Linking.openURL(resolveMediaUrl(url)).catch(() =>
      Alert.alert("خطا", "قادر به باز کردن فایل نیستید"),
    );
  };

  // ---------------------------------------------------------------------
  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header title="کارخانگی" showBack onBackPress={() => router.back()} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.centerText}>در حال بارگذاری...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !homework) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header title="خطا" showBack onBackPress={() => router.back()} />
        <View style={styles.center}>
          <Ionicons name="alert-circle" size={60} color={Colors.danger} />
          <Text style={styles.errorText}>{error || "کارخانگی یافت نشد"}</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={load}>
            <Text style={styles.primaryButtonText}>تلاش مجدد</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const sub = homework.submission;
  const isGraded = !!sub && sub.grade !== null && sub.grade !== undefined;
  const canSubmit = !sub && !homework.isOverdue;

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Header title={homework.title} showBack onBackPress={() => router.back()} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Details */}
          <View style={styles.card}>
            <Text style={styles.title}>{homework.title}</Text>
            {!!homework.description && (
              <Text style={styles.bodyText}>{homework.description}</Text>
            )}

            {!!homework.instructions && (
              <>
                <Text style={styles.label}>راهنما</Text>
                <Text style={styles.bodyText}>{homework.instructions}</Text>
              </>
            )}

            <View style={styles.infoRow}>
              <View style={styles.infoItem}>
                <Ionicons name="calendar-outline" size={16} color={Colors.textSecondary} />
                <Text style={styles.infoText}>
                  مهلت: {homework.dueDateFormatted || homework.dueDate}
                </Text>
              </View>
              <View style={styles.infoItem}>
                <Ionicons name="trophy-outline" size={16} color={Colors.textSecondary} />
                <Text style={styles.infoText}>نمره کل: {homework.maxGrade}</Text>
              </View>
            </View>
          </View>

          {/* Existing submission (read-only) */}
          {sub && (
            <View style={styles.card}>
              <View style={styles.statusRow}>
                <Ionicons
                  name={isGraded ? "ribbon" : "checkmark-circle"}
                  size={22}
                  color={isGraded ? Colors.success : Colors.info}
                />
                <Text style={styles.statusText}>
                  {submissionStatusLabel(sub.status)}
                </Text>
              </View>

              <Text style={styles.cardSub}>
                زمان ارسال: {sub.submittedAtFormatted || sub.submittedAt}
              </Text>

              {isGraded && (
                <View style={styles.gradeBox}>
                  <Text style={styles.gradeText}>
                    {sub.grade} / {homework.maxGrade}
                  </Text>
                </View>
              )}

              {!!sub.feedback && (
                <>
                  <Text style={styles.label}>بازخورد معلم</Text>
                  <Text style={styles.bodyText}>{sub.feedback}</Text>
                </>
              )}

              {!!sub.content && (
                <>
                  <Text style={styles.label}>متن ارسالی شما</Text>
                  <Text style={styles.bodyText}>{sub.content}</Text>
                </>
              )}

              {!!sub.fileUrl && (
                <TouchableOpacity
                  style={styles.fileRow}
                  onPress={() => openFile(sub.fileUrl as string)}
                >
                  <Ionicons name="document-attach" size={22} color={Colors.primary} />
                  <Text style={styles.fileName}>مشاهده فایل ارسال‌شده</Text>
                  <Ionicons name="open-outline" size={18} color={Colors.primary} />
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* Overdue and not submitted */}
          {!sub && homework.isOverdue && (
            <View style={[styles.card, styles.overdueCard]}>
              <Ionicons name="alert-circle" size={24} color={Colors.danger} />
              <Text style={styles.overdueText}>مهلت ارسال گذشته است</Text>
            </View>
          )}

          {/* Submit form */}
          {canSubmit && (
            <View style={styles.card}>
              <Text style={styles.label}>پاسخ شما (اختیاری)</Text>
              <TextInput
                style={styles.textArea}
                value={content}
                onChangeText={setContent}
                placeholder="پاسخ خود را بنویسید..."
                placeholderTextColor={Colors.textSecondary}
                multiline
                textAlign="right"
                textAlignVertical="top"
                editable={!submitting}
              />

              <TouchableOpacity
                style={styles.pickButton}
                onPress={pickFile}
                disabled={submitting}
              >
                <Ionicons name="attach" size={20} color={Colors.primary} />
                <Text style={styles.pickButtonText}>
                  {file ? "تغییر فایل" : "افزودن فایل"}
                </Text>
              </TouchableOpacity>
              <Text style={styles.hint}>
                تصویر، ویدیو، صوت یا PDF — حداکثر ۵۰ مگابایت
              </Text>

              {file && (
                <View style={styles.fileRow}>
                  <Ionicons name="document" size={22} color={Colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fileName} numberOfLines={1}>
                      {file.name}
                    </Text>
                    {!!file.size && (
                      <Text style={styles.cardSub}>{formatSize(file.size)}</Text>
                    )}
                  </View>
                  <TouchableOpacity onPress={() => setFile(null)} disabled={submitting}>
                    <Ionicons name="close-circle" size={22} color={Colors.danger} />
                  </TouchableOpacity>
                </View>
              )}

              <TouchableOpacity
                style={[styles.submitButton, submitting && { opacity: 0.6 }]}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Ionicons name="send" size={18} color="#fff" />
                    <Text style={styles.submitButtonText}>ارسال</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scrollContent: { padding: 16, paddingBottom: 40 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  centerText: { marginTop: 14, fontSize: 15, color: Colors.textSecondary },
  errorText: {
    fontSize: 16,
    color: Colors.text,
    marginTop: 14,
    marginBottom: 18,
    textAlign: "center",
  },
  primaryButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 26,
    paddingVertical: 12,
    borderRadius: 10,
  },
  primaryButtonText: { color: "#fff", fontSize: 15, fontWeight: "bold" },

  card: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 16,
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: "bold",
    color: Colors.text,
    marginBottom: 8,
    textAlign: "right",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: Colors.text,
    marginTop: 12,
    marginBottom: 6,
    textAlign: "right",
  },
  bodyText: { fontSize: 14, color: Colors.text, lineHeight: 23, textAlign: "right" },
  cardSub: { fontSize: 12, color: Colors.textSecondary, textAlign: "right" },
  infoRow: { flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 14 },
  infoItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  infoText: { fontSize: 13, color: Colors.textSecondary },

  statusRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  statusText: { fontSize: 16, fontWeight: "bold", color: Colors.text },
  gradeBox: {
    alignSelf: "flex-start",
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.success,
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 10,
  },
  gradeText: { fontSize: 20, fontWeight: "bold", color: Colors.success },

  fileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
  },
  fileName: { flex: 1, fontSize: 14, color: Colors.text, textAlign: "right" },

  overdueCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderColor: Colors.danger,
  },
  overdueText: { fontSize: 15, fontWeight: "600", color: Colors.danger },

  textArea: {
    minHeight: 120,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: Colors.text,
  },
  pickButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderStyle: "dashed",
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 14,
  },
  pickButtonText: { fontSize: 14, fontWeight: "600", color: Colors.primary },
  hint: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 6,
    textAlign: "right",
  },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.primary,
    borderRadius: 10,
    paddingVertical: 14,
    marginTop: 18,
  },
  submitButtonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
});