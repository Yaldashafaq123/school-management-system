/* eslint-disable react-hooks/set-state-in-effect */
// app/(student)/lessons/[id]/result.tsx
import { Header } from "@/components/Header";
import { Colors } from "@/constants/Colors";
import {
    ExamResult,
    ExamResultQuestion,
    getLessonExamResult,
} from "@/src/config/studentCoursesApi";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

function statusLabel(status?: string): string {
  switch ((status || "").toUpperCase()) {
    case "SUBMITTED":
      return "ارسال شده";
    case "AUTO_SUBMITTED":
      return "ارسال خودکار (خروج از آزمون)";
    case "TIMEOUT":
      return "پایان زمان";
    case "GRADED":
      return "تصحیح شده";
    case "IN_PROGRESS":
      return "در حال انجام";
    default:
      return status || "-";
  }
}

function statusColor(status?: string): string {
  switch ((status || "").toUpperCase()) {
    case "SUBMITTED":
    case "GRADED":
      return Colors.success;
    case "AUTO_SUBMITTED":
      return Colors.warning;
    case "TIMEOUT":
      return Colors.danger;
    default:
      return Colors.info;
  }
}

export default function ExamResultScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string; examId: string }>();
  const lessonId = Number(params.id);
  const examId = Number(params.examId);

  const [result, setResult] = useState<ExamResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!examId || Number.isNaN(examId)) {
      setError("شناسه آزمون نامعتبر است");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const res = await getLessonExamResult(examId);
    if (res.success && res.data) {
      setResult(res.data);
    } else {
      const msg =
        res.status === 409
          ? "این آزمون هنوز در حال انجام است و نتیجه‌ای ندارد"
          : res.message || "مشکلی در دریافت نتیجه آزمون پیش آمد";
      setError(msg);
      Alert.alert("خطا", msg);
    }
    setLoading(false);
  }, [examId]);

  useEffect(() => {
    load();
  }, [load]);

  const backToLesson = () => {
    router.replace(`/(student)/lessons/${lessonId}` as any);
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header title="نتیجه آزمون" showBack onBackPress={backToLesson} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.centerText}>در حال بارگذاری نتیجه...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !result) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header title="نتیجه آزمون" showBack onBackPress={backToLesson} />
        <View style={styles.center}>
          <Ionicons name="alert-circle" size={60} color={Colors.danger} />
          <Text style={styles.errorText}>{error || "نتیجه‌ای یافت نشد"}</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={load}>
            <Text style={styles.primaryButtonText}>تلاش مجدد</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.primaryButton, styles.secondaryButton]}
            onPress={backToLesson}
          >
            <Text style={[styles.primaryButtonText, { color: Colors.text }]}>
              بازگشت به درس
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const grade = result.grade ?? 0;
  const totalMarks = result.totalMarks || 0;
  const percentage =
    result.percentage !== null && result.percentage !== undefined
      ? result.percentage
      : totalMarks > 0
        ? (grade / totalMarks) * 100
        : 0;
  const pct = Math.min(100, Math.max(0, percentage));
  const scoreColor =
    pct >= 70 ? Colors.success : pct >= 50 ? Colors.warning : Colors.danger;
  const sColor = statusColor(result.status);

  const renderQuestion = (q: ExamResultQuestion, i: number) => {
    const isShort = q.type === "SHORT";
    const pending = isShort && q.isCorrect === null && !result.isFullyGraded;
    const answered = !!(q.yourAnswer && q.yourAnswer.trim());

    let answerColor: string = Colors.border;
    if (q.isCorrect === true) answerColor = Colors.success;
    else if (q.isCorrect === false) answerColor = Colors.danger;

    return (
      <View key={q.id} style={styles.qCard}>
        <View style={styles.qHeader}>
          <Text style={styles.qIndex}>سوال {i + 1}</Text>
          <Text style={styles.qMarks}>{q.marks} نمره</Text>
        </View>
        <Text style={styles.qText}>{q.text}</Text>

        <Text style={styles.qLabel}>پاسخ شما</Text>
        <View style={[styles.answerBox, { borderColor: answerColor }]}>
          {q.isCorrect !== null && (
            <Ionicons
              name={q.isCorrect ? "checkmark-circle" : "close-circle"}
              size={20}
              color={answerColor}
            />
          )}
          <Text
            style={[
              styles.answerText,
              !answered && { color: Colors.textSecondary },
            ]}
          >
            {answered ? q.yourAnswer : "بدون پاسخ"}
          </Text>
        </View>

        {q.type === "MCQ" && !!q.correctAnswer && (
          <>
            <Text style={styles.qLabel}>پاسخ صحیح</Text>
            <View style={[styles.answerBox, { borderColor: Colors.success }]}>
              <Ionicons
                name="checkmark-circle"
                size={20}
                color={Colors.success}
              />
              <Text style={styles.answerText}>{q.correctAnswer}</Text>
            </View>
          </>
        )}

        {pending && (
          <View style={styles.pendingBox}>
            <Ionicons
              name="hourglass-outline"
              size={16}
              color={Colors.warning}
            />
            <Text style={styles.pendingText}>در انتظار تصحیح توسط معلم</Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Header title="نتیجه آزمون" showBack onBackPress={backToLesson} />

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.summaryCard}>
          <Text style={styles.examTitle}>{result.examTitle}</Text>

          <View style={[styles.scoreCircle, { borderColor: scoreColor }]}>
            <Text style={[styles.scoreMain, { color: scoreColor }]}>
              {grade}
            </Text>
            <Text style={styles.scoreSub}>از {totalMarks}</Text>
          </View>

          <View style={styles.percentWrap}>
            <View style={styles.percentHeader}>
              <Text style={styles.percentLabel}>درصد</Text>
              <Text style={[styles.percentValue, { color: scoreColor }]}>
                {Math.round(pct)}%
              </Text>
            </View>
            <View style={styles.percentTrack}>
              <View
                style={[
                  styles.percentFill,
                  { width: `${pct}%`, backgroundColor: scoreColor },
                ]}
              />
            </View>
          </View>

          <View style={[styles.statusBadge, { borderColor: sColor }]}>
            <Text style={[styles.statusBadgeText, { color: sColor }]}>
              {statusLabel(result.status)}
            </Text>
          </View>

          {!!(result.submittedAtFormatted || result.submittedAt) && (
            <Text style={styles.dateText}>
              زمان ارسال: {result.submittedAtFormatted || result.submittedAt}
            </Text>
          )}

          {!result.isFullyGraded && (
            <View style={styles.pendingBox}>
              <Ionicons
                name="hourglass-outline"
                size={16}
                color={Colors.warning}
              />
              <Text style={styles.pendingText}>
                برخی سوالات هنوز توسط معلم تصحیح نشده‌اند؛ نمره نهایی ممکن است
                تغییر کند.
              </Text>
            </View>
          )}
        </View>

        <Text style={styles.sectionTitle}>جزئیات سوالات</Text>
        {(result.questions || []).map(renderQuestion)}
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.backButton} onPress={backToLesson}>
          <Ionicons name="arrow-forward" size={18} color="#fff" />
          <Text style={styles.backButtonText}>بازگشت به درس</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  scroll: { padding: 16, paddingBottom: 30 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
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
    marginTop: 8,
  },
  secondaryButton: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  primaryButtonText: { color: "#fff", fontSize: 15, fontWeight: "bold" },

  summaryCard: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    padding: 18,
    alignItems: "center",
    marginBottom: 20,
  },
  examTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: Colors.text,
    marginBottom: 16,
    textAlign: "center",
  },
  scoreCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 8,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  scoreMain: { fontSize: 38, fontWeight: "bold" },
  scoreSub: { fontSize: 14, color: Colors.textSecondary },
  percentWrap: { alignSelf: "stretch", marginBottom: 14 },
  percentHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  percentLabel: { fontSize: 13, color: Colors.textSecondary },
  percentValue: { fontSize: 14, fontWeight: "bold" },
  percentTrack: {
    height: 10,
    backgroundColor: Colors.border,
    borderRadius: 5,
    overflow: "hidden",
  },
  percentFill: { height: "100%", borderRadius: 5 },
  statusBadge: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: Colors.background,
  },
  statusBadgeText: { fontSize: 13, fontWeight: "600" },
  dateText: { fontSize: 12, color: Colors.textSecondary, marginTop: 10 },

  sectionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: Colors.text,
    marginBottom: 10,
    textAlign: "right",
  },
  qCard: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  qHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  qIndex: { fontSize: 13, fontWeight: "bold", color: Colors.primary },
  qMarks: { fontSize: 12, color: Colors.textSecondary },
  qText: {
    fontSize: 15,
    fontWeight: "600",
    color: Colors.text,
    lineHeight: 25,
    marginBottom: 10,
    textAlign: "right",
  },
  qLabel: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 6,
    marginBottom: 4,
    textAlign: "right",
  },
  answerBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 2,
    borderRadius: 10,
    padding: 10,
    backgroundColor: Colors.background,
  },
  answerText: { flex: 1, fontSize: 14, color: Colors.text, textAlign: "right" },
  pendingBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.warning,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    alignSelf: "stretch",
  },
  pendingText: {
    flex: 1,
    fontSize: 12,
    color: Colors.text,
    textAlign: "right",
  },

  bottomBar: {
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    padding: 12,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 10,
  },
  backButtonText: { color: "#fff", fontSize: 16, fontWeight: "bold" },
});
