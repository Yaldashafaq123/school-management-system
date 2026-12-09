/* eslint-disable react-hooks/immutability */
/* eslint-disable react-hooks/set-state-in-effect */
// app/(student)/lessons/[id].tsx
import { Header } from "@/components/Header";
import { Colors } from "@/constants/Colors";
import {
  completeLesson,
  ExamAttempt,
  getLessonDetail,
  Homework,
  Lesson,
  resolveMediaUrl,
  saveLessonProgress,
} from "@/src/config/studentCoursesApi";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import {
  ComponentProps,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import YoutubePlayer from "react-native-youtube-iframe";

type IconName = ComponentProps<typeof Ionicons>["name"];
type TabKey = "overview" | "homework" | "exams";

const { width } = Dimensions.get("window");
const VIDEO_HEIGHT = Math.round(width * 0.56);

// ---------------------------------------------------------------------------
// Video source helpers
// ---------------------------------------------------------------------------
type VideoSourceInfo =
  | { kind: "youtube"; videoId: string }
  | { kind: "direct"; uri: string }
  | { kind: "external"; url: string }
  | { kind: "none" };

function extractYouTubeId(url: string): string | null {
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([^&\n?#]+)/,
    /youtube\.com\/shorts\/([^&\n?#]+)/,
    /youtube\.com\/live\/([^&\n?#]+)/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m && m[1]) return m[1];
  }
  return null;
}

function resolveVideoSource(raw?: string | null): VideoSourceInfo {
  if (!raw) return { kind: "none" };
  if (raw.includes("youtube.com") || raw.includes("youtu.be")) {
    const videoId = extractYouTubeId(raw);
    if (videoId) return { kind: "youtube", videoId };
  }
  const full = resolveMediaUrl(raw);
  if (/\.(mp4|mov|m4v|webm|m3u8)(\?.*)?$/i.test(full)) {
    return { kind: "direct", uri: full };
  }
  return { kind: "external", url: full };
}

// ---------------------------------------------------------------------------
// Presentation helpers
// ---------------------------------------------------------------------------
function homeworkBadge(hw: Homework): {
  label: string;
  color: string;
  icon: IconName;
} {
  if (hw.submission) {
    if (hw.submission.grade !== null && hw.submission.grade !== undefined) {
      return {
        label: `نمره: ${hw.submission.grade} / ${hw.maxGrade}`,
        color: Colors.success,
        icon: "ribbon",
      };
    }
    return { label: "ارسال شده", color: Colors.info, icon: "checkmark-circle" };
  }
  if (hw.isOverdue) {
    return { label: "مهلت گذشته", color: Colors.danger, icon: "alert-circle" };
  }
  return { label: "ارسال نشده", color: Colors.warning, icon: "time" };
}

export default function LessonViewerScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const lessonId = Number(params.id);

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [completing, setCompleting] = useState(false);
  const [ytPlay, setYtPlay] = useState(false);

  const loadedIdRef = useRef<number | null>(null);
  const seekedRef = useRef<number | null>(null);
  const positionRef = useRef(0);
  const durationRef = useRef(0);
  const lastSavedRef = useRef(0);
  const completedRef = useRef(false);
  const ytRef = useRef<any>(null);
  const ytPlayingRef = useRef(false);

  const source = useMemo(
    () => resolveVideoSource(lesson?.videoUrl),
    [lesson?.videoUrl],
  );

  // expo-video player (null source is valid and simply idles)
  const player = useVideoPlayer(
    source.kind === "direct" ? source.uri : null,
    (p) => {
      p.loop = false;
    },
  );

  // -------------------------------------------------------------------------
  // Load lesson
  // -------------------------------------------------------------------------
  const loadLesson = useCallback(
    async (silent: boolean) => {
      if (!lessonId || Number.isNaN(lessonId)) {
        setError("شناسه درس نامعتبر است");
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      const res = await getLessonDetail(lessonId);
      if (res.success && res.data) {
        setLesson(res.data);
        completedRef.current = res.data.isCompleted;
        if (!silent) {
          positionRef.current = res.data.lastPosition || 0;
          lastSavedRef.current = res.data.lastPosition || 0;
          durationRef.current = 0;
        }
        loadedIdRef.current = lessonId;
        setError(null);
      } else if (!silent) {
        const msg = res.message || "درس مورد نظر یافت نشد";
        setError(msg);
        Alert.alert("خطا", msg);
      }
      setLoading(false);
    },
    [lessonId],
  );

  // Reload whenever screen regains focus (e.g. coming back from homework/exam)
  useFocusEffect(
    useCallback(() => {
      loadLesson(loadedIdRef.current === lessonId);
    }, [loadLesson, lessonId]),
  );

  // Reset per-lesson UI state when navigating between lessons
  useEffect(() => {
    setActiveTab("overview");
    setYtPlay(false);
    ytPlayingRef.current = false;
  }, [lessonId]);

  // -------------------------------------------------------------------------
  // Completion
  // -------------------------------------------------------------------------
  const handleComplete = useCallback(
    async (auto: boolean) => {
      if (completedRef.current) return;
      completedRef.current = true;
      setCompleting(true);
      const res = await completeLesson(
        lessonId,
        Math.floor(positionRef.current || 0),
      );
      setCompleting(false);
      if (res.success) {
        if (!auto) Alert.alert("موفقیت", "درس با موفقیت تکمیل شد!");
        loadLesson(true);
      } else {
        completedRef.current = false;
        if (!auto) {
          Alert.alert("خطا", res.message || "مشکلی در ثبت تکمیل درس پیش آمد");
        }
      }
    },
    [lessonId, loadLesson],
  );

  // -------------------------------------------------------------------------
  // Resume position (direct video only, once per lesson)
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!lesson || source.kind !== "direct") return;
    if (seekedRef.current === lesson.id) return;
    seekedRef.current = lesson.id;
    if (lesson.lastPosition > 0 && !lesson.isCompleted) {
      try {
        player.currentTime = lesson.lastPosition;
      } catch {
        // player not ready yet; ignore
      }
    }
  }, [lesson, source.kind, player]);

  // -------------------------------------------------------------------------
  // Position tracking (1s), 90% auto-complete, progress save (15s)
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!lesson) return;
    const currentLessonId = lesson.id;

    const tracker = setInterval(() => {
      try {
        if (source.kind === "direct") {
          const t = player.currentTime;
          if (t > 0) positionRef.current = t;
          const d = player.duration;
          if (d > 0) durationRef.current = d;
        } else if (source.kind === "youtube" && ytPlayingRef.current) {
          ytRef.current
            ?.getCurrentTime?.()
            .then((t: number) => {
              if (t > 0) positionRef.current = t;
            })
            .catch(() => {});
          ytRef.current
            ?.getDuration?.()
            .then((d: number) => {
              if (d > 0) durationRef.current = d;
            })
            .catch(() => {});
        }
      } catch {
        // player may be released; ignore
      }

      if (
        !completedRef.current &&
        durationRef.current > 0 &&
        positionRef.current / durationRef.current >= 0.9
      ) {
        handleComplete(true);
      }
    }, 1000);

    const saver = setInterval(() => {
      const pos = Math.floor(positionRef.current);
      if (pos > 0 && pos !== lastSavedRef.current) {
        lastSavedRef.current = pos;
        saveLessonProgress(currentLessonId, pos);
      }
    }, 15000);

    return () => {
      clearInterval(tracker);
      clearInterval(saver);
      const pos = Math.floor(positionRef.current);
      if (pos > 0 && pos !== lastSavedRef.current) {
        lastSavedRef.current = pos;
        saveLessonProgress(currentLessonId, pos);
      }
    };
  }, [lesson?.id, source.kind, player, handleComplete]); // eslint-disable-line react-hooks/exhaustive-deps

  // Direct video finished
  useEffect(() => {
    if (source.kind !== "direct") return;
    const sub = player.addListener("playToEnd", () => {
      handleComplete(true);
    });
    return () => sub.remove();
  }, [player, source.kind, handleComplete]);

  // -------------------------------------------------------------------------
  // YouTube state
  // -------------------------------------------------------------------------
  const onYtState = useCallback(
    (state: string) => {
      if (state === "playing") {
        ytPlayingRef.current = true;
      } else if (state === "ended") {
        ytPlayingRef.current = false;
        setYtPlay(false);
        handleComplete(true);
      } else if (state === "paused") {
        ytPlayingRef.current = false;
      }
    },
    [handleComplete],
  );

  // -------------------------------------------------------------------------
  // Navigation
  // -------------------------------------------------------------------------
  const openHomework = (hw: Homework) => {
    router.push({
      pathname: "/(student)/lessons/[id]/homework",
      params: { id: String(lessonId), assignmentId: String(hw.id) },
    } as any);
  };

  const startExam = (exam: ExamAttempt) => {
    router.push({
      pathname: "/(student)/lessons/[id]/exam",
      params: {
        id: String(lessonId),
        examId: String(exam.id),
        title: exam.title,
        duration: String(exam.duration),
        totalMarks: String(exam.totalMarks),
        questionCount: String(exam.questionCount),
      },
    } as any);
  };

  const openResult = (exam: ExamAttempt) => {
    router.push({
      pathname: "/(student)/lessons/[id]/result",
      params: { id: String(lessonId), examId: String(exam.id) },
    } as any);
  };

  const goToLesson = (targetId: number) => {
    router.replace(`/(student)/lessons/${targetId}` as any);
  };

  const openUrl = (url: string) => {
    const full = resolveMediaUrl(url);
    Linking.openURL(full).catch(() =>
      Alert.alert("خطا", "قادر به باز کردن لینک نیستید"),
    );
  };

  // -------------------------------------------------------------------------
  // Render states
  // -------------------------------------------------------------------------
  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header title="درس" showBack onBackPress={() => router.back()} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.centerText}>در حال بارگذاری...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !lesson) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <Header title="خطا" showBack onBackPress={() => router.back()} />
        <View style={styles.center}>
          <Ionicons name="alert-circle" size={60} color={Colors.danger} />
          <Text style={styles.errorText}>
            {error || "درس مورد نظر یافت نشد"}
          </Text>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => loadLesson(false)}
          >
            <Text style={styles.primaryButtonText}>تلاش مجدد</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const homework = lesson.homework || [];
  const exams = lesson.exams || [];
  const attachments = lesson.attachments || [];

  const renderVideo = () => {
    if (source.kind === "youtube") {
      return (
        <View style={styles.videoBox}>
          <YoutubePlayer
            ref={ytRef}
            height={VIDEO_HEIGHT}
            play={ytPlay}
            videoId={source.videoId}
            onChangeState={onYtState}
          />
        </View>
      );
    }
    if (source.kind === "direct") {
      return (
        <VideoView
          style={styles.videoBox}
          player={player}
          nativeControls
          contentFit="contain"
          allowsPictureInPicture
        />
      );
    }
    if (source.kind === "external") {
      return (
        <View style={[styles.videoBox, styles.videoPlaceholder]}>
          <Ionicons name="videocam" size={44} color="#fff" />
          <Text style={styles.videoUrlText} numberOfLines={2}>
            {source.url}
          </Text>
          <TouchableOpacity
            style={styles.externalButton}
            onPress={() => openUrl(source.url)}
          >
            <Ionicons name="open-outline" size={18} color="#fff" />
            <Text style={styles.externalButtonText}>پخش در مرورگر</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={[styles.videoBox, styles.videoPlaceholder]}>
        <Ionicons name="videocam-off" size={44} color="#fff" />
        <Text style={styles.videoUrlText}>ویدیویی برای این درس وجود ندارد</Text>
      </View>
    );
  };

  const renderOverview = () => (
    <View>
      <Text style={styles.description}>
        {lesson.description || "توضیحاتی برای این درس ثبت نشده است."}
      </Text>

      <Text style={styles.sectionTitle}>فایل‌های پیوست</Text>
      {attachments.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="folder-open" size={40} color={Colors.textSecondary} />
          <Text style={styles.emptyText}>
            هیچ فایلی برای این درس وجود ندارد
          </Text>
        </View>
      ) : (
        attachments.map((att) => (
          <TouchableOpacity
            key={att.id}
            style={styles.card}
            onPress={() => openUrl(att.url)}
          >
            <Ionicons name="document-text" size={26} color={Colors.primary} />
            <View style={styles.cardBody}>
              <Text style={styles.cardTitle}>{att.title}</Text>
              {!!att.fileSize && (
                <Text style={styles.cardSub}>{att.fileSize}</Text>
              )}
            </View>
            <Ionicons
              name="download-outline"
              size={22}
              color={Colors.primary}
            />
          </TouchableOpacity>
        ))
      )}
    </View>
  );

  const renderHomework = () => {
    if (homework.length === 0) {
      return (
        <View style={styles.emptyState}>
          <Ionicons
            name="clipboard-outline"
            size={44}
            color={Colors.textSecondary}
          />
          <Text style={styles.emptyText}>
            کارخانگی‌ای برای این درس وجود ندارد
          </Text>
        </View>
      );
    }
    return homework.map((hw) => {
      const badge = homeworkBadge(hw);
      return (
        <TouchableOpacity
          key={hw.id}
          style={styles.card}
          onPress={() => openHomework(hw)}
        >
          <Ionicons name="clipboard" size={26} color={Colors.primary} />
          <View style={styles.cardBody}>
            <Text style={styles.cardTitle}>{hw.title}</Text>
            <Text style={styles.cardSub}>
              مهلت: {hw.dueDateFormatted || hw.dueDate}
            </Text>
            <View style={[styles.badge, { borderColor: badge.color }]}>
              <Ionicons name={badge.icon} size={13} color={badge.color} />
              <Text style={[styles.badgeText, { color: badge.color }]}>
                {badge.label}
              </Text>
            </View>
          </View>
          <Ionicons
            name="chevron-back"
            size={20}
            color={Colors.textSecondary}
          />
        </TouchableOpacity>
      );
    });
  };

  const renderExam = (exam: ExamAttempt) => {
    let action: React.ReactNode;
    if (exam.canStart) {
      action = (
        <TouchableOpacity
          style={[styles.examButton, { backgroundColor: Colors.success }]}
          onPress={() => startExam(exam)}
        >
          <Ionicons name="play" size={18} color="#fff" />
          <Text style={styles.examButtonText}>شروع آزمون</Text>
        </TouchableOpacity>
      );
    } else if (exam.isAttempted && exam.canViewResult) {
      action = (
        <TouchableOpacity
          style={[styles.examButton, { backgroundColor: Colors.primary }]}
          onPress={() => openResult(exam)}
        >
          <Ionicons name="stats-chart" size={18} color="#fff" />
          <Text style={styles.examButtonText}>مشاهده نتیجه</Text>
        </TouchableOpacity>
      );
    } else if (exam.isAttempted && !exam.canViewResult) {
      action = (
        <View>
          <Text style={styles.warningText}>
            ⚠️ این آزمون قبلاً شروع شده است و قابل ادامه نیست.
          </Text>
          <TouchableOpacity
            style={[styles.examButton, { backgroundColor: Colors.warning }]}
            onPress={() => startExam(exam)}
          >
            <Ionicons name="refresh" size={18} color="#fff" />
            <Text style={styles.examButtonText}>ادامه آزمون</Text>
          </TouchableOpacity>
        </View>
      );
    } else {
      action = (
        <View style={[styles.examButton, styles.examButtonDisabled]}>
          <Ionicons name="lock-closed" size={18} color={Colors.textSecondary} />
          <Text
            style={[styles.examButtonText, { color: Colors.textSecondary }]}
          >
            آزمون منتشر نشده
          </Text>
        </View>
      );
    }

    return (
      <View key={exam.id} style={styles.examCard}>
        <Text style={styles.cardTitle}>{exam.title}</Text>
        {!!exam.description && (
          <Text style={styles.cardSub}>{exam.description}</Text>
        )}
        <View style={styles.examMeta}>
          <View style={styles.metaItem}>
            <Ionicons
              name="time-outline"
              size={15}
              color={Colors.textSecondary}
            />
            <Text style={styles.metaText}>{exam.duration} دقیقه</Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons
              name="trophy-outline"
              size={15}
              color={Colors.textSecondary}
            />
            <Text style={styles.metaText}>{exam.totalMarks} نمره</Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons
              name="help-circle-outline"
              size={15}
              color={Colors.textSecondary}
            />
            <Text style={styles.metaText}>{exam.questionCount} سوال</Text>
          </View>
        </View>
        {action}
      </View>
    );
  };

  const renderExams = () => {
    if (exams.length === 0) {
      return (
        <View style={styles.emptyState}>
          <Ionicons
            name="school-outline"
            size={44}
            color={Colors.textSecondary}
          />
          <Text style={styles.emptyText}>آزمونی برای این درس وجود ندارد</Text>
        </View>
      );
    }
    return exams.map(renderExam);
  };

  const tabs: { key: TabKey; label: string }[] = [
    { key: "overview", label: "توضیحات" },
    { key: "homework", label: `کارخانگی (${homework.length})` },
    { key: "exams", label: `آزمون‌ها (${exams.length})` },
  ];

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Header
        title={`درس: ${lesson.title}`}
        showBack
        onBackPress={() => router.back()}
      />

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {renderVideo()}

        <View style={styles.infoContainer}>
          <Text style={styles.lessonTitle}>{lesson.title}</Text>

          <View style={styles.metaRow}>
            {!!lesson.teacherName && (
              <View style={styles.metaItem}>
                <Ionicons
                  name="person-outline"
                  size={15}
                  color={Colors.textSecondary}
                />
                <Text style={styles.metaText}>{lesson.teacherName}</Text>
              </View>
            )}
            {!!lesson.courseTitle && (
              <View style={styles.metaItem}>
                <Ionicons
                  name="book-outline"
                  size={15}
                  color={Colors.textSecondary}
                />
                <Text style={styles.metaText}>{lesson.courseTitle}</Text>
              </View>
            )}
            {!!lesson.duration && (
              <View style={styles.metaItem}>
                <Ionicons
                  name="time-outline"
                  size={15}
                  color={Colors.textSecondary}
                />
                <Text style={styles.metaText}>{String(lesson.duration)}</Text>
              </View>
            )}
            {lesson.isCompleted && (
              <View style={[styles.badge, { borderColor: Colors.success }]}>
                <Ionicons
                  name="checkmark-circle"
                  size={14}
                  color={Colors.success}
                />
                <Text style={[styles.badgeText, { color: Colors.success }]}>
                  تکمیل شده
                </Text>
              </View>
            )}
          </View>

          <View style={styles.progressCard}>
            <View style={styles.progressHeader}>
              <Text style={styles.progressTitle}>پیشرفت دوره</Text>
              <Text style={styles.progressPercent}>
                {Math.round(lesson.courseProgress || 0)}%
              </Text>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.min(
                      100,
                      Math.max(0, lesson.courseProgress || 0),
                    )}%`,
                  },
                ]}
              />
            </View>
          </View>

          <View style={styles.tabsContainer}>
            {tabs.map((t) => (
              <TouchableOpacity
                key={t.key}
                style={[styles.tab, activeTab === t.key && styles.tabActive]}
                onPress={() => setActiveTab(t.key)}
              >
                <Text
                  style={[
                    styles.tabText,
                    activeTab === t.key && styles.tabTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.tabContent}>
            {activeTab === "overview" && renderOverview()}
            {activeTab === "homework" && renderHomework()}
            {activeTab === "exams" && renderExams()}
          </View>
        </View>
      </ScrollView>

      {/* Bottom navigation */}
      <View style={styles.bottomBar}>
        {lesson.isCompleted ? (
          <View style={[styles.completeButton, styles.completeButtonDone]}>
            <Ionicons
              name="checkmark-circle"
              size={20}
              color={Colors.success}
            />
            <Text
              style={[styles.completeButtonText, { color: Colors.success }]}
            >
              این درس تکمیل شده است
            </Text>
          </View>
        ) : (
          <TouchableOpacity
            style={[styles.completeButton, completing && { opacity: 0.6 }]}
            onPress={() => handleComplete(false)}
            disabled={completing}
          >
            {completing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="checkmark-done" size={20} color="#fff" />
                <Text style={styles.completeButtonText}>
                  علامت‌گذاری به عنوان تکمیل شده
                </Text>
              </>
            )}
          </TouchableOpacity>
        )}

        <View style={styles.navRow}>
          <TouchableOpacity
            style={[styles.navButton, !lesson.prevLesson && styles.navDisabled]}
            disabled={!lesson.prevLesson}
            onPress={() =>
              lesson.prevLesson && goToLesson(lesson.prevLesson.id)
            }
          >
            <Ionicons name="arrow-forward" size={18} color={Colors.text} />
            <Text style={styles.navText}>درس قبلی</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.navButton, !lesson.nextLesson && styles.navDisabled]}
            disabled={!lesson.nextLesson}
            onPress={() =>
              lesson.nextLesson && goToLesson(lesson.nextLesson.id)
            }
          >
            <Text style={styles.navText}>درس بعدی</Text>
            <Ionicons name="arrow-back" size={18} color={Colors.text} />
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { flex: 1 },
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
  },
  primaryButtonText: { color: "#fff", fontSize: 15, fontWeight: "bold" },

  videoBox: { width: "100%", height: VIDEO_HEIGHT, backgroundColor: "#000" },
  videoPlaceholder: {
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  videoUrlText: {
    color: "#fff",
    fontSize: 12,
    marginTop: 10,
    textAlign: "center",
    opacity: 0.85,
  },
  externalButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 14,
  },
  externalButtonText: { color: "#fff", fontSize: 14, fontWeight: "600" },

  infoContainer: { padding: 16 },
  lessonTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: Colors.text,
    marginBottom: 10,
    textAlign: "right",
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { fontSize: 13, color: Colors.textSecondary },

  progressCard: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  progressHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  progressTitle: { fontSize: 13, color: Colors.textSecondary },
  progressPercent: { fontSize: 13, fontWeight: "bold", color: Colors.primary },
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

  tabsContainer: {
    flexDirection: "row",
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    overflow: "hidden",
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    paddingHorizontal: 4,
  },
  tabActive: { backgroundColor: Colors.primary },
  tabText: { fontSize: 13, color: Colors.text, fontWeight: "500" },
  tabTextActive: { color: "#fff" },
  tabContent: { minHeight: 180, paddingBottom: 12 },

  description: {
    fontSize: 14,
    color: Colors.text,
    lineHeight: 24,
    marginBottom: 20,
    textAlign: "right",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: Colors.text,
    marginBottom: 10,
    textAlign: "right",
  },

  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    padding: 12,
    gap: 12,
    marginBottom: 10,
  },
  cardBody: { flex: 1 },
  cardTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: Colors.text,
    textAlign: "right",
  },
  cardSub: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 3,
    textAlign: "right",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 6,
    backgroundColor: Colors.card,
  },
  badgeText: { fontSize: 11, fontWeight: "600" },

  emptyState: { alignItems: "center", justifyContent: "center", padding: 32 },
  emptyText: {
    marginTop: 10,
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: "center",
  },

  examCard: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  examMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 14,
    marginVertical: 10,
  },
  examButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
  },
  examButtonDisabled: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  examButtonText: { color: "#fff", fontSize: 15, fontWeight: "bold" },
  warningText: {
    fontSize: 12,
    color: Colors.warning,
    marginBottom: 8,
    textAlign: "right",
  },

  bottomBar: {
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    padding: 12,
    gap: 10,
  },
  completeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: 10,
  },
  completeButtonDone: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.success,
  },
  completeButtonText: { color: "#fff", fontSize: 14, fontWeight: "bold" },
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
    paddingVertical: 11,
    borderRadius: 10,
  },
  navDisabled: { opacity: 0.4 },
  navText: { fontSize: 14, color: Colors.text, fontWeight: "500" },
});
