/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable react-hooks/immutability */
// app/(teacher)/course/create.tsx
import { Header } from "@/components/Header";
import { Colors } from "@/constants/Colors";
import { apiRequest } from "@/src/config/api";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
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

interface Class {
  id: number;
  name: string;
  section: string | null;
  academicYearId: number | null;
}

interface FormData {
  title: string;
  subjectId: number | null;
  subject: string;
  classId: number | null;
  description: string;
  objectives: string[];
  requirements: string[];
  duration: string;
  schedule: string;
  capacity: string;
}

export default function CreateCourse() {
  const router = useRouter();
  const [step, setStep] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);
  const [fetchingData, setFetchingData] = useState<boolean>(true);
  const [fetchingSubjects, setFetchingSubjects] = useState<boolean>(false);
  const [courseImage, setCourseImage] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);

  const [showClassModal, setShowClassModal] = useState(false);
  const [showSubjectModal, setShowSubjectModal] = useState(false);

  const [formData, setFormData] = useState<FormData>({
    title: "",
    subjectId: null,
    subject: "",
    classId: null,
    description: "",
    objectives: [""],
    requirements: [""],
    duration: "",
    schedule: "",
    capacity: "",
  });

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    if (formData.classId) {
      fetchSubjectsByClass(formData.classId);
    } else {
      setSubjects([]);
    }
  }, [formData.classId]);

  const fetchInitialData = async (): Promise<void> => {
    try {
      setFetchingData(true);
      const classesResponse = await apiRequest("/teacher/available-classes");
      const classesData = classesResponse.data || classesResponse || [];
      setClasses(classesData);
    } catch (error) {
      console.error("خطا در دریافت اطلاعات:", error);
      Alert.alert(
        "خطا",
        "در دریافت اطلاعات خطا رخ داد. لطفاً صفحه را تازه‌سازی کنید.",
      );
      setClasses([]);
    } finally {
      setFetchingData(false);
    }
  };

  const fetchSubjectsByClass = async (classId: number): Promise<void> => {
    try {
      setFetchingSubjects(true);
      if (!classId) {
        setSubjects([]);
        return;
      }
      const response = await apiRequest(
        `/teacher/subjects/by-class/${classId}`,
      );
      let subjectsData: Subject[] = [];
      if (
        response &&
        response.success === true &&
        Array.isArray(response.data)
      ) {
        subjectsData = response.data;
      } else if (Array.isArray(response)) {
        subjectsData = response;
      } else if (response && Array.isArray(response.subjects)) {
        subjectsData = response.subjects;
      }
      setSubjects(subjectsData);
    } catch (error) {
      console.error("❌ Error fetching subjects:", error);
      setSubjects([]);
      Alert.alert("خطا", "دریافت لیست دروس با مشکل مواجه شد.");
    } finally {
      setFetchingSubjects(false);
    }
  };

  const pickImage = async (): Promise<void> => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("مجوز لازم", "برای انتخاب عکس به دسترسی گالری نیاز دارید.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
    });
    if (!result.canceled) {
      setCourseImage(result.assets[0].uri);
    }
  };

  const uploadImage = async (): Promise<string | null> => {
    if (!courseImage) return null;
    try {
      setUploadingImage(true);
      const formData = new FormData();
      formData.append("image", {
        uri: courseImage,
        type: "image/jpeg",
        name: "course.jpg",
      } as any);
      const response = await apiRequest("/upload", {
        method: "POST",
        body: formData,
        headers: { "Content-Type": "multipart/form-data" },
      });
      return response.url;
    } catch (error) {
      console.error("Error uploading image:", error);
      Alert.alert("خطا", "آپلود عکس با مشکل مواجه شد.");
      return null;
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddItem = (type: "objectives" | "requirements"): void => {
    setFormData({ ...formData, [type]: [...formData[type], ""] });
  };

  const handleUpdateItem = (
    type: "objectives" | "requirements",
    index: number,
    value: string,
  ): void => {
    const newItems = [...formData[type]];
    newItems[index] = value;
    setFormData({ ...formData, [type]: newItems });
  };

  const handleRemoveItem = (
    type: "objectives" | "requirements",
    index: number,
  ): void => {
    const newItems = formData[type].filter((_, i) => i !== index);
    setFormData({ ...formData, [type]: newItems });
  };

  const getSelectedSubjectName = () => {
    if (!formData.subjectId) return "ابتدا یک صنف انتخاب کنید";
    const selected = subjects.find((s) => s.id === formData.subjectId);
    return selected ? selected.name : "لطفا درس را انتخاب کنید";
  };

  const getSelectedClassName = () => {
    if (!formData.classId) return "لطفا صنف را انتخاب کنید";
    const selected = classes.find((c) => c.id === formData.classId);
    return selected
      ? `${selected.name}${selected.section ? ` - ${selected.section}` : ""}`
      : "لطفا صنف را انتخاب کنید";
  };

  const validateStep = (): boolean => {
    switch (step) {
      case 1:
        if (!formData.title.trim()) {
          Alert.alert("خطا", "عنوان دوره را وارد کنید.");
          return false;
        }
        if (!formData.classId) {
          Alert.alert("خطا", "لطفا ابتدا صنف را انتخاب کنید.");
          return false;
        }
        if (!formData.subjectId) {
          Alert.alert("خطا", "لطفا درس را انتخاب کنید.");
          return false;
        }
        return true;
      case 2:
        if (!formData.description.trim()) {
          Alert.alert("خطا", "توضیحات دوره را وارد کنید.");
          return false;
        }
        return true;
      case 3:
        if (!formData.duration) {
          Alert.alert("خطا", "مدت دوره را وارد کنید.");
          return false;
        }
        return true;
      default:
        return true;
    }
  };

  const handleNext = (): void => {
    if (validateStep()) {
      if (step < 3) {
        setStep(step + 1);
      } else {
        handleSubmit();
      }
    }
  };

  const handleBack = (): void => {
    if (step === 1) {
      router.back();
    } else {
      setStep(step - 1);
    }
  };

  const handleSubmit = async (): Promise<void> => {
    try {
      setLoading(true);
      let thumbnailUrl: string | null = null;
      if (courseImage) {
        thumbnailUrl = await uploadImage();
        if (!thumbnailUrl && courseImage) {
          Alert.alert(
            "خطا",
            "آپلود عکس با مشکل مواجه شد. لطفا دوباره تلاش کنید.",
          );
          setLoading(false);
          return;
        }
      }
      const selectedSubject = subjects.find((s) => s.id === formData.subjectId);
      const courseData = {
        title: formData.title,
        description: formData.description,
        subject: selectedSubject?.name || formData.subject,
        duration: parseInt(formData.duration) || 0,
        schedule: formData.schedule || null,
        capacity: formData.capacity ? parseInt(formData.capacity) : null,
        thumbnail: thumbnailUrl,
        classId: formData.classId,
        objectives: formData.objectives
          .filter((obj) => obj.trim() !== "")
          .map((text) => ({ text })),
        requirements: formData.requirements
          .filter((req) => req.trim() !== "")
          .map((text) => ({ text })),
      };
      await apiRequest("/teacher/courses", {
        method: "POST",
        body: JSON.stringify(courseData),
      });
      Alert.alert("موفقیت", "دوره با موفقیت ایجاد شد.", [
        {
          text: "باشه",
          onPress: () => router.replace("/(teacher)/courses" as any),
        },
      ]);
    } catch (error: any) {
      console.error("خطا در ایجاد دوره:", error);
      Alert.alert("خطا", error.message || "مشکلی پیش آمد. دوباره تلاش کنید.");
    } finally {
      setLoading(false);
    }
  };

  const renderClassSelector = () => (
    <Modal
      visible={showClassModal}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setShowClassModal(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>انتخاب صنف</Text>
            <TouchableOpacity onPress={() => setShowClassModal(false)}>
              <Ionicons name="close" size={24} color={Colors.text} />
            </TouchableOpacity>
          </View>
          <FlatList
            data={classes}
            keyExtractor={(item) => item.id.toString()}
            style={styles.modalList}
            showsVerticalScrollIndicator={true}
            ListEmptyComponent={
              <View style={styles.modalEmpty}>
                <Text style={styles.modalEmptyText}>هیچ صنفی موجود نیست</Text>
              </View>
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.modalItem}
                onPress={() => {
                  setFormData({
                    ...formData,
                    classId: item.id,
                    subjectId: null,
                  });
                  setShowClassModal(false);
                }}
              >
                <Text
                  style={[
                    styles.modalItemText,
                    formData.classId === item.id &&
                      styles.modalItemTextSelected,
                  ]}
                >
                  {item.name}
                  {item.section ? ` - ${item.section}` : ""}
                </Text>
                {formData.classId === item.id && (
                  <Ionicons name="checkmark" size={20} color={Colors.primary} />
                )}
              </TouchableOpacity>
            )}
          />
        </View>
      </View>
    </Modal>
  );

  const renderSubjectSelector = () => (
    <Modal
      visible={showSubjectModal}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setShowSubjectModal(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>انتخاب درس</Text>
            <TouchableOpacity onPress={() => setShowSubjectModal(false)}>
              <Ionicons name="close" size={24} color={Colors.text} />
            </TouchableOpacity>
          </View>
          {fetchingSubjects ? (
            <View style={styles.modalLoading}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={styles.modalLoadingText}>در حال بارگذاری...</Text>
            </View>
          ) : subjects.length === 0 ? (
            <View style={styles.modalEmpty}>
              <Text style={styles.modalEmptyText}>
                درسی برای این صنف وجود ندارد
              </Text>
            </View>
          ) : (
            <FlatList
              data={subjects}
              keyExtractor={(item) => item.id.toString()}
              style={styles.modalList}
              showsVerticalScrollIndicator={true}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.modalItem}
                  onPress={() => {
                    setFormData({
                      ...formData,
                      subjectId: item.id,
                      subject: item.name,
                    });
                    setShowSubjectModal(false);
                  }}
                >
                  <Text
                    style={[
                      styles.modalItemText,
                      formData.subjectId === item.id &&
                        styles.modalItemTextSelected,
                    ]}
                  >
                    {item.name}
                  </Text>
                  {formData.subjectId === item.id && (
                    <Ionicons
                      name="checkmark"
                      size={20}
                      color={Colors.primary}
                    />
                  )}
                </TouchableOpacity>
              )}
            />
          )}
        </View>
      </View>
    </Modal>
  );

  const renderStep1 = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>اطلاعات پایه دوره</Text>

      <TouchableOpacity style={styles.imagePicker} onPress={pickImage}>
        {courseImage ? (
          <Image source={{ uri: courseImage }} style={styles.courseImage} />
        ) : (
          <View style={styles.imagePlaceholder}>
            <Ionicons name="image" size={40} color={Colors.textSecondary} />
            <Text style={styles.imagePlaceholderText}>
              عکس دوره را انتخاب کنید
            </Text>
          </View>
        )}
      </TouchableOpacity>

      <View style={styles.formGroup}>
        <Text style={styles.label}>عنوان دوره *</Text>
        <TextInput
          style={styles.input}
          value={formData.title}
          onChangeText={(text) => setFormData({ ...formData, title: text })}
          placeholder="مثال: ریاضی صنف هفتم"
          placeholderTextColor={Colors.textSecondary}
          textAlign="right"
        />
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>صنف *</Text>
        {fetchingData ? (
          <ActivityIndicator size="small" color={Colors.primary} />
        ) : (
          <TouchableOpacity
            style={styles.selectorButton}
            onPress={() => setShowClassModal(true)}
          >
            <Text
              style={[
                styles.selectorText,
                !formData.classId && styles.selectorPlaceholder,
              ]}
            >
              {getSelectedClassName()}
            </Text>
            <Ionicons
              name="chevron-down"
              size={20}
              color={Colors.textSecondary}
            />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>درس *</Text>
        {!formData.classId ? (
          <View style={[styles.selectorButton, styles.selectorDisabled]}>
            <Text style={[styles.selectorText, styles.selectorPlaceholder]}>
              ابتدا یک صنف انتخاب کنید
            </Text>
          </View>
        ) : fetchingSubjects ? (
          <ActivityIndicator size="small" color={Colors.primary} />
        ) : (
          <TouchableOpacity
            style={[
              styles.selectorButton,
              subjects.length === 0 && styles.selectorDisabled,
            ]}
            onPress={() => subjects.length > 0 && setShowSubjectModal(true)}
            disabled={subjects.length === 0}
          >
            <Text
              style={[
                styles.selectorText,
                !formData.subjectId && styles.selectorPlaceholder,
              ]}
            >
              {subjects.length === 0
                ? "درسی برای این صنف وجود ندارد"
                : getSelectedSubjectName()}
            </Text>
            {subjects.length > 0 && (
              <Ionicons
                name="chevron-down"
                size={20}
                color={Colors.textSecondary}
              />
            )}
          </TouchableOpacity>
        )}
      </View>

      {renderClassSelector()}
      {renderSubjectSelector()}
    </View>
  );

  const renderStep2 = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>توضیحات و اهداف</Text>

      <View style={styles.formGroup}>
        <Text style={styles.label}>توضیحات دوره *</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={formData.description}
          onChangeText={(text) =>
            setFormData({ ...formData, description: text })
          }
          placeholder="توضیحات کامل دوره را بنویسید..."
          placeholderTextColor={Colors.textSecondary}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          textAlign="right"
        />
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>اهداف یادگیری</Text>
        <ScrollView
          style={styles.listContainer}
          showsVerticalScrollIndicator={false}
        >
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
                textAlign="right"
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
        </ScrollView>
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
        <ScrollView
          style={styles.listContainer}
          showsVerticalScrollIndicator={false}
        >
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
                textAlign="right"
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
        </ScrollView>
        <TouchableOpacity
          style={styles.addItemButton}
          onPress={() => handleAddItem("requirements")}
        >
          <Ionicons name="add" size={20} color={Colors.primary} />
          <Text style={styles.addItemText}>افزودن پیش‌نیاز</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderStep3 = () => (
    <View style={styles.stepContent}>
      <Text style={styles.stepTitle}>زمان‌بندی و ظرفیت</Text>

      <View style={styles.formGroup}>
        <Text style={styles.label}>مدت دوره (ساعت) *</Text>
        <TextInput
          style={styles.input}
          value={formData.duration}
          onChangeText={(text) => setFormData({ ...formData, duration: text })}
          placeholder="مثال: 20"
          placeholderTextColor={Colors.textSecondary}
          keyboardType="numeric"
          textAlign="right"
        />
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>برنامه کلاسی (اختیاری)</Text>
        <TextInput
          style={styles.input}
          value={formData.schedule}
          onChangeText={(text) => setFormData({ ...formData, schedule: text })}
          placeholder="مثال: شنبه و دوشنبه ۱۰:۳۰"
          placeholderTextColor={Colors.textSecondary}
          textAlign="right"
        />
      </View>

      <View style={styles.formGroup}>
        <Text style={styles.label}>ظرفیت (اختیاری)</Text>
        <TextInput
          style={styles.input}
          value={formData.capacity}
          onChangeText={(text) => setFormData({ ...formData, capacity: text })}
          placeholder="مثال: 30"
          placeholderTextColor={Colors.textSecondary}
          keyboardType="numeric"
          textAlign="right"
        />
      </View>

      <View style={styles.summary}>
        <Text style={styles.summaryTitle}>خلاصه دوره</Text>
        <SummaryRow label="عنوان" value={formData.title || "—"} />
        <SummaryRow label="صنف" value={getSelectedClassName()} />
        <SummaryRow label="درس" value={getSelectedSubjectName()} />
        <SummaryRow
          label="مدت"
          value={formData.duration ? `${formData.duration} ساعت` : "—"}
        />
        <SummaryRow label="برنامه" value={formData.schedule || "—"} />
        <SummaryRow label="ظرفیت" value={formData.capacity || "—"} />
      </View>
    </View>
  );

  if (fetchingData && classes.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <Header title="ایجاد دوره" showBack onBackPress={() => router.back()} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>در حال بارگذاری...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Header title="ایجاد دوره جدید" showBack onBackPress={handleBack} />

      {/* Step indicator */}
      <View style={styles.stepsBar}>
        {[1, 2, 3].map((s) => (
          <View key={s} style={styles.stepWrap}>
            <View style={[styles.stepDot, step >= s && styles.stepDotActive]}>
              <Text
                style={[
                  styles.stepDotText,
                  step >= s && styles.stepDotTextActive,
                ]}
              >
                {s}
              </Text>
            </View>
            {s < 3 && (
              <View
                style={[styles.stepLine, step > s && styles.stepLineActive]}
              />
            )}
          </View>
        ))}
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {step === 1 && renderStep1()}
        {step === 2 && renderStep2()}
        {step === 3 && renderStep3()}
        <View style={{ height: 40 }} />
      </ScrollView>

      <View style={styles.footer}>
        {step > 1 && (
          <TouchableOpacity
            style={[styles.button, styles.cancelButton]}
            onPress={handleBack}
          >
            <Text style={styles.cancelButtonText}>قبلی</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[
            styles.button,
            styles.submitButton,
            loading && styles.submitButtonDisabled,
          ]}
          onPress={handleNext}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Ionicons
              name={step === 3 ? "checkmark" : "arrow-forward"}
              size={20}
              color="#fff"
            />
          )}
          <Text style={styles.submitButtonText}>
            {loading ? "در حال ذخیره..." : step === 3 ? "ایجاد دوره" : "بعدی"}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 12, fontSize: 14, color: Colors.textSecondary },
  content: { flex: 1 },
  stepsBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    paddingHorizontal: 24,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  stepWrap: { flexDirection: "row", alignItems: "center" },
  stepDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.background,
    borderWidth: 2,
    borderColor: Colors.border,
    justifyContent: "center",
    alignItems: "center",
  },
  stepDotActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  stepDotText: {
    fontSize: 14,
    fontWeight: "bold",
    color: Colors.textSecondary,
  },
  stepDotTextActive: { color: "#fff" },
  stepLine: {
    width: 40,
    height: 2,
    backgroundColor: Colors.border,
    marginHorizontal: 4,
  },
  stepLineActive: { backgroundColor: Colors.primary },
  stepContent: { padding: 20 },
  stepTitle: {
    fontSize: 20,
    fontWeight: "bold",
    color: Colors.text,
    marginBottom: 20,
    textAlign: "right",
  },
  imagePicker: {
    height: 180,
    backgroundColor: Colors.card,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: Colors.border,
    borderStyle: "dashed",
    marginBottom: 20,
    overflow: "hidden",
  },
  courseImage: { width: "100%", height: "100%", resizeMode: "cover" },
  imagePlaceholder: { flex: 1, justifyContent: "center", alignItems: "center" },
  imagePlaceholderText: {
    fontSize: 14,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  formGroup: { marginBottom: 20 },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: Colors.text,
    marginBottom: 8,
    textAlign: "right",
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
  textArea: { minHeight: 100, textAlignVertical: "top" },
  selectorButton: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 8,
    padding: 14,
  },
  selectorDisabled: { opacity: 0.5 },
  selectorText: {
    fontSize: 15,
    color: Colors.text,
    flex: 1,
    textAlign: "right",
  },
  selectorPlaceholder: { color: Colors.textSecondary },
  listContainer: { maxHeight: 200 },
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 8,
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
    gap: 6,
    marginTop: 8,
  },
  addItemText: { fontSize: 14, color: Colors.primary, fontWeight: "600" },
  footer: {
    flexDirection: "row",
    padding: 16,
    gap: 12,
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  button: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    borderRadius: 10,
    gap: 8,
  },
  cancelButton: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cancelButtonText: { fontSize: 16, color: Colors.text, fontWeight: "500" },
  submitButton: { backgroundColor: Colors.primary },
  submitButtonDisabled: { opacity: 0.5 },
  submitButtonText: { fontSize: 16, color: "#fff", fontWeight: "bold" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "75%",
    paddingBottom: 20,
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
  modalList: { padding: 16 },
  modalItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    backgroundColor: Colors.card,
    borderRadius: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalItemText: { fontSize: 15, color: Colors.text },
  modalItemTextSelected: { color: Colors.primary, fontWeight: "bold" },
  modalLoading: { padding: 40, alignItems: "center" },
  modalLoadingText: { marginTop: 12, color: Colors.textSecondary },
  modalEmpty: { padding: 40, alignItems: "center" },
  modalEmptyText: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: "center",
  },
  summary: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  summaryTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: Colors.text,
    marginBottom: 12,
    textAlign: "right",
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  summaryLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
    textAlign: "right",
  },
  summaryValue: {
    fontSize: 13,
    color: Colors.text,
    fontWeight: "500",
    textAlign: "left",
    flex: 1,
    marginLeft: 12,
  },
});
