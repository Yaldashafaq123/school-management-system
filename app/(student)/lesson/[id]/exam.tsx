// app/(student)/lessons/[id]/exam.tsx
//
// NOTE ON SCREENSHOT PROTECTION: Expo Go cannot block screenshots / screen
// recording. In a native (dev/production) build you could add expo-screen-capture
// (preventScreenCaptureAsync) here. Intentionally NOT implemented.
//
import { Header } from "@/components/Header";
import { Colors } from "@/constants/Colors";
import {
    ExamQuestion,
    ExamSubmission,
    isAlreadyAttempted,
    isForbidden,
    saveLessonExamProgress,
    startLessonExam,
    submitLessonExam,
} from "@/src/config/studentCoursesApi";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    AppState,
    BackHandler,
    I18nManager,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

/**
 * How MCQ answers are sent to the backend:
 *  - "text":  the option's text (e.g. "تهران")
 *  - "index": the zero-based option index as a string (e.g. "2")
 * Change this ONE constant if your grader compares against the other format.
 */
const MCQ_ANSWER_FORMAT: "text" | "index" = "text";

type Phase = "intro" | "starting" | "running" | "submitting" | "left" | "error";

function optionLabel(o: unknown): string {
  if (typeof o === "string") return o;
  if (o && typeof o === "object") {
    const r = o as Record<string, unknown>;
    return String(r.text ?? r.label ?? r.value ?? "");
  }
  return String(o ?? "");
}

function optionValue(label: string, index: number): string {
  return MCQ_ANSWER_FORMAT === "index" ? String(index) : label;
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export default function ExamScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    examId: string;
    title?: string;
    duration?: string;
    totalMarks?: string;
    questionCount?: string;
  }>();
  const lessonId = Number(params.id);
  const examId = Number(params.examId);

  const [phase, setPhase] = useState<Phase>("intro");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorFatal, setErrorFatal] = useState(false);
  const [exam, setExam] = useState<ExamSubmission | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [leaveBusy, setLeaveBusy] = useState(false);

  const answersRef = useRef<Record<string, string>>({});
  const finishedRef = useRef(false);
  const offsetRef = useRef(0); // serverNow - clientNow at receipt of /start
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leavePromiseRef = useRef<Promise<unknown> | null>(null);

  const questions: ExamQuestion[] = useMemo(
    () => [...(exam?.questions || [])].sort((a, b) => a.order - b.order),
    [exam],
  );

  // ---------------------------------------------------------------------
  // Navigation helper
  // ---------------------------------------------------------------------
  const goToResult = useCallback(() => {
    router.replace({
      pathname: "/(student)/lessons/[id]/result",
      params: { id: String(lessonId), examId: String(examId) },
    } as any);
  }, [router, lessonId, examId]);

  const clearSaveTimer = () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  };

  useEffect(() => clearSaveTimer, []);

  // ---------------------------------------------------------------------
  // Remaining time — always derived from the SERVER's absolute endsAt,
  // corrected by the clock offset measured when /start responded.
  // ---------------------------------------------------------------------
  const computeRemaining = useCallback((endsAt: number) => {
    const serverNowEstimate = Date.now() + offsetRef.current;
    return Math.max(0, Math.ceil((endsAt - serverNowEstimate) / 1000));
  }, []);

  // ---------------------------------------------------------------------
  // Start
  // ---------------------------------------------------------------------
  const handleStart = useCallback(async () => {
    if (!examId || Number.isNaN(examId)) {
      setErrorMsg("شناسه آزمون نامعتبر است");
      setErrorFatal(true);
      setPhase("error");
      return;
    }
    setPhase("starting");
    setErrorMsg(null);
    setErrorFatal(false);

    const res = await startLessonExam(examId);

    if (res.success && res.data) {
      offsetRef.current = (res.data.serverNow || Date.now()) - Date.now();
      finishedRef.current = false;
      answersRef.current = {};
      setAnswers({});
      setIndex(0);
      setExam(res.data);
      setRemaining(computeRemaining(res.data.endsAt));
      setPhase("running");
      return;
    }

    if (isAlreadyAttempted(res)) {
      Alert.alert(
        "توجه",
        "قبلاً در این آزمون شرکت کرده‌اید",
        [{ text: "مشاهده نتیجه", onPress: goToResult }],
        { cancelable: false },
      );
      return;
    }

    const msg = res.message || "مشکلی در شروع آزمون پیش آمد";
    Alert.alert("خطا", msg);
    setErrorMsg(msg);
    setErrorFatal(isForbidden(res));
    setPhase("error");
  }, [examId, computeRemaining, goToResult]);

  // ---------------------------------------------------------------------
  // Answers + debounced silent save
  // ---------------------------------------------------------------------
  const updateAnswer = (questionId: number, value: string) => {
    const key = String(questionId);
    const next = { ...answersRef.current, [key]: value };
    answersRef.current = next;
    setAnswers(next);

    clearSaveTimer();
    saveTimerRef.current = setTimeout(() => {
      if (finishedRef.current) return;
      saveLessonExamProgress(examId, { answers: answersRef.current }).then(
        (r) => {
          if (!r.success) console.warn("[EXAM] silent save failed:", r.message);
        },
      );
    }, 2000);
  };

  // ---------------------------------------------------------------------
  // Final submit paths
  // ---------------------------------------------------------------------

  // Timer hit zero: submit BEFORE navigating anywhere.
  const handleTimeUp = useCallback(async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearSaveTimer();
    setPhase("submitting");

    let res = await submitLessonExam(examId, { answers: answersRef.current });
    if (!res.success && !isAlreadyAttempted(res)) {
      // Fallback: lock it as AUTO_SUBMITTED
      const fb = await saveLessonExamProgress(examId, {
        answers: answersRef.current,
        autoSubmitted: true,
      });
      if (!fb.success && !isAlreadyAttempted(fb)) {
        Alert.alert(
          "خطا",
          fb.message || res.message || "ارسال خودکار آزمون با مشکل مواجه شد",
        );
      }
    }
    goToResult();
  }, [examId, goToResult]);

  // Manual submit
  const doManualSubmit = useCallback(async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearSaveTimer();
    setPhase("submitting");

    const res = await submitLessonExam(examId, { answers: answersRef.current });
    if (res.success || isAlreadyAttempted(res)) {
      goToResult();
      return;
    }
    // Failed: let the student try again
    finishedRef.current = false;
    setPhase("running");
    Alert.alert("خطا", res.message || "مشکلی در ارسال آزمون پیش آمد");
  }, [examId, goToResult]);

  const confirmSubmit = () => {
    const unanswered = questions.filter(
      (q) => !(answersRef.current[String(q.id)] || "").trim(),
    ).length;
    const prefix = unanswered > 0 ? `${unanswered} سوال بدون پاسخ است. ` : "";
    Alert.alert(
      "ارسال آزمون",
      `${prefix}آیا مطمئن هستید؟ پس از ارسال نمی‌توانید تغییر دهید.`,
      [
        { text: "لغو", style: "cancel" },
        { text: "ارسال", style: "destructive", onPress: doManualSubmit },
      ],
    );
  };

  // ---------------------------------------------------------------------
  // Timer tick
  // ---------------------------------------------------------------------
  useEffect(() => {
    if (phase !== "running" || !exam) return;
    const tick = () => {
      const r = computeRemaining(exam.endsAt);
      setRemaining(r);
      if (r <= 0) handleTimeUp();
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [phase, exam, computeRemaining, handleTimeUp]);

  // ---------------------------------------------------------------------
  // AppState: OPTION A (strictest) — leaving the app ends the exam at once.
  // ---------------------------------------------------------------------
  const handleLeave = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    clearSaveTimer();
    setPhase("left");
    leavePromiseRef.current = saveLessonExamProgress(examId, {
      answers: answersRef.current,
      autoSubmitted: true,
    });
  }, [examId]);

  useEffect(() => {
    if (phase !== "running") return;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "background" || next === "inactive") handleLeave();
    });
    return () => sub.remove();
  }, [phase, handleLeave]);

  const dismissLeaveModal = async () => {
    setLeaveBusy(true);
    try {
      const first: any = await leavePromiseRef.current;
      if (!first?.success && !isAlreadyAttempted(first || {})) {
        // one retry now that we're foreground again
        await saveLessonExamProgress(examId, {
          answers: answersRef.current,
          autoSubmitted: true,
        });
      }
    } catch {
      // ignore — result screen will report real state
    }
    setLeaveBusy(false);
    goToResult();
  };

  // ---------------------------------------------------------------------
  // Block Android hardware back during the exam
  // ---------------------------------------------------------------------
  useEffect(() => {
    if (phase !== "running" && phase !== "submitting" && phase !== "left")
      return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (phase === "running") {
        Alert.alert("توجه", "در حین آزمون نمی‌توانید خارج شوید.");
      }
      return true;
    });
    return () => sub.remove();
  }, [phase]);

  // ---------------------------------------------------------------------
  // Render: intro (pre-exam confirmation modal)
  // ---------------------------------------------------------------------
  const infoTitle = params.title;
  const infoDuration = params.duration;
  const infoMarks = params.totalMarks;
  const infoCount = params.questionCount;

  const introModal = (
    <Modal visible={phase === "intro"} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <Ionicons name="shield-checkmark" size={44} color={Colors.warning} />
          <Text style={styles.modalTitle}>
            {infoTitle ? infoTitle : "شروع آزمون"}
          </Text>

          {infoTitle ? (
            <View style={styles.infoBox}>
              {!!infoDuration && (
                <Text style={styles.infoLine}>
                  مدت آزمون: {infoDuration} دقیقه
                </Text>
              )}
              {!!infoMarks && (
                <Text style={styles.infoLine}>نمره کل: {infoMarks}</Text>
              )}
              {!!infoCount && (
                <Text style={styles.infoLine}>تعداد سوالات: {infoCount}</Text>
              )}
            </View>
          ) : (
            <Text style={styles.modalText}>
              شما در حال شروع آزمون هستید. فقط یک بار مجاز هستید.
            </Text>
          )}

          <View style={styles.warningBox}>
            <Text style={styles.warningLine}>
              ⚠️ شما فقط یک بار می‌توانید در این آزمون شرکت کنید
            </Text>
            <Text style={styles.warningLine}>
              اگر از آزمون خارج شوید، نمره فعلی شما ثبت می‌شود
            </Text>
            {!!infoDuration && (
              <Text style={styles.warningLine}>
                زمان آزمون: {infoDuration} دقیقه
              </Text>
            )}
          </View>

          <View style={styles.modalButtons}>
            <TouchableOpacity
              style={[styles.modalButton, styles.cancelButton]}
              onPress={() => router.back()}
            >
              <Text style={styles.cancelButtonText}>لغو</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalButton, styles.startButton]}
              onPress={handleStart}
            >
              <Text style={styles.startButtonText}>شروع آزمون</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  if (phase === "intro") {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header title="آزمون" showBack onBackPress={() => router.back()} />
        {introModal}
      </SafeAreaView>
    );
  }

  if (phase === "starting") {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header title="آزمون" />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.centerText}>در حال آماده‌سازی آزمون...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === "error") {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header title="خطا" showBack onBackPress={() => router.back()} />
        <View style={styles.center}>
          <Ionicons name="alert-circle" size={60} color={Colors.danger} />
          <Text style={styles.errorText}>{errorMsg || "خطایی رخ داد"}</Text>
          {!errorFatal && (
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleStart}
            >
              <Text style={styles.primaryButtonText}>تلاش مجدد</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.primaryButton, styles.secondaryButton]}
            onPress={() => router.back()}
          >
            <Text style={[styles.primaryButtonText, { color: Colors.text }]}>
              بازگشت
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------------------
  // Render: running / submitting / left
  // ---------------------------------------------------------------------
  const total = questions.length;
  const current = questions[index];
  const isLast = index === total - 1;
  const lowTime = remaining < 60;
  const progressPct = total > 0 ? ((index + 1) / total) * 100 : 0;

  const renderQuestionBody = () => {
    if (!current) return null;
    const key = String(current.id);
    const value = answers[key] || "";

    if (current.type === "MCQ") {
      const options = Array.isArray(current.options) ? current.options : [];
      return options.map((opt, i) => {
        const label = optionLabel(opt);
        const val = optionValue(label, i);
        const selected = value === val;
        return (
          <TouchableOpacity
            key={`${current.id}-${i}`}
            style={[styles.option, selected && styles.optionSelected]}
            onPress={() => updateAnswer(current.id, val)}
            activeOpacity={0.8}
          >
            <View style={[styles.radio, selected && styles.radioSelected]}>
              {selected && <View style={styles.radioDot} />}
            </View>
            <Text style={styles.optionText}>{label}</Text>
          </TouchableOpacity>
        );
      });
    }

    if (current.type === "FILE") {
      return (
        <View style={styles.fileNotice}>
          <Ionicons name="document-attach" size={28} color={Colors.warning} />
          <Text style={styles.fileNoticeText}>
            این سوال نیاز به آپلود فایل دارد — لطفاً پس از آزمون به معلم اطلاع
            دهید
          </Text>
        </View>
      );
    }

    // SHORT
    return (
      <TextInput
        style={styles.textArea}
        value={value}
        onChangeText={(t) => updateAnswer(current.id, t)}
        placeholder="پاسخ خود را بنویسید..."
        placeholderTextColor={Colors.textSecondary}
        multiline
        textAlign="right"
        textAlignVertical="top"
        editable={phase === "running"}
      />
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Stack.Screen options={{ gestureEnabled: false }} />
      <Header title={exam?.title || "آزمون"} />

      {/* Timer + counter */}
      <View style={styles.topBar}>
        <View style={styles.topRow}>
          <Text style={styles.counterText}>
            سوال {index + 1} از {total}
          </Text>
          <View
            style={[styles.timerBox, lowTime && { borderColor: Colors.danger }]}
          >
            <Ionicons
              name="timer-outline"
              size={18}
              color={lowTime ? Colors.danger : Colors.text}
            />
            <Text
              style={[
                styles.timerText,
                { color: lowTime ? Colors.danger : Colors.text },
              ]}
            >
              {formatClock(remaining)}
            </Text>
          </View>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          {current && (
            <View style={styles.questionCard}>
              <Text style={styles.marksText}>{current.marks} نمره</Text>
              <Text style={styles.questionText}>{current.text}</Text>
              {renderQuestionBody()}
            </View>
          )}
        </ScrollView>

        {/* Bottom buttons */}
        <View style={styles.bottomBar}>
          <View style={styles.navRow}>
            <TouchableOpacity
              style={[styles.navButton, index === 0 && styles.navDisabled]}
              disabled={index === 0 || phase !== "running"}
              onPress={() => setIndex((i) => Math.max(0, i - 1))}
            >
              <Ionicons name="arrow-forward" size={18} color={Colors.text} />
              <Text style={styles.navText}>قبلی</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.navButton, isLast && styles.navDisabled]}
              disabled={isLast || phase !== "running"}
              onPress={() => setIndex((i) => Math.min(total - 1, i + 1))}
            >
              <Text style={styles.navText}>بعدی</Text>
              <Ionicons name="arrow-back" size={18} color={Colors.text} />
            </TouchableOpacity>
          </View>

          {isLast && (
            <TouchableOpacity
              style={[
                styles.submitButton,
                phase !== "running" && { opacity: 0.6 },
              ]}
              disabled={phase !== "running"}
              onPress={confirmSubmit}
            >
              {phase === "submitting" ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name="send" size={18} color="#fff" />
                  <Text style={styles.submitText}>ارسال آزمون</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>

      {/* Submitting overlay (timeout / manual) */}
      <Modal visible={phase === "submitting"} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.modalText}>در حال ارسال آزمون...</Text>
          </View>
        </View>
      </Modal>

      {/* Blocking modal after leaving the app */}
      <Modal visible={phase === "left"} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Ionicons name="lock-closed" size={44} color={Colors.danger} />
            <Text style={styles.modalTitle}>
              شما از آزمون خارج شدید. آزمون شما ثبت شد.
            </Text>
            <TouchableOpacity
              style={[
                styles.modalButton,
                styles.startButton,
                { alignSelf: "stretch" },
              ]}
              onPress={dismissLeaveModal}
              disabled={leaveBusy}
            >
              {leaveBusy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.startButtonText}>مشاهده نتیجه</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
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

  // top bar — row is forced so the timer sits on the physical right
  topBar: {
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
  },
  topRow: {
    flexDirection: I18nManager.isRTL ? "row-reverse" : "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  counterText: { fontSize: 15, fontWeight: "600", color: Colors.text },
  timerBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: Colors.background,
  },
  timerText: {
    fontSize: 16,
    fontWeight: "bold",
    fontVariant: ["tabular-nums"],
  },
  progressTrack: {
    height: 6,
    backgroundColor: Colors.border,
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: Colors.primary,
    borderRadius: 3,
  },

  body: { padding: 16, paddingBottom: 24 },
  questionCard: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 16,
  },
  marksText: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginBottom: 8,
    textAlign: "right",
  },
  questionText: {
    fontSize: 17,
    fontWeight: "600",
    color: Colors.text,
    lineHeight: 28,
    marginBottom: 16,
    textAlign: "right",
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    marginBottom: 10,
  },
  optionSelected: { borderColor: Colors.primary, borderWidth: 2 },
  optionText: { flex: 1, fontSize: 15, color: Colors.text, textAlign: "right" },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  radioSelected: { borderColor: Colors.primary },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: Colors.primary,
  },
  textArea: {
    minHeight: 150,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: Colors.text,
  },
  fileNotice: {
    alignItems: "center",
    gap: 10,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.warning,
    borderRadius: 10,
  },
  fileNoticeText: {
    fontSize: 14,
    color: Colors.text,
    textAlign: "center",
    lineHeight: 22,
  },

  bottomBar: {
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    padding: 12,
    gap: 10,
  },
  navRow: { flexDirection: "row", gap: 10 },
  navButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 12,
    borderRadius: 10,
  },
  navDisabled: { opacity: 0.4 },
  navText: { fontSize: 14, fontWeight: "500", color: Colors.text },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.success,
    paddingVertical: 14,
    borderRadius: 10,
  },
  submitText: { color: "#fff", fontSize: 16, fontWeight: "bold" },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: Colors.text,
    textAlign: "center",
  },
  modalText: {
    fontSize: 14,
    color: Colors.text,
    textAlign: "center",
    lineHeight: 22,
  },
  infoBox: { alignSelf: "stretch", gap: 4 },
  infoLine: { fontSize: 14, color: Colors.text, textAlign: "right" },
  warningBox: {
    alignSelf: "stretch",
    borderWidth: 1,
    borderColor: Colors.warning,
    borderRadius: 10,
    padding: 12,
    gap: 6,
  },
  warningLine: {
    fontSize: 13,
    color: Colors.text,
    textAlign: "right",
    lineHeight: 21,
  },
  modalButtons: { flexDirection: "row", gap: 10, alignSelf: "stretch" },
  modalButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 13,
    borderRadius: 10,
  },
  cancelButton: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelButtonText: { color: Colors.text, fontSize: 15, fontWeight: "600" },
  startButton: { backgroundColor: Colors.success },
  startButtonText: { color: "#fff", fontSize: 15, fontWeight: "bold" },
});
