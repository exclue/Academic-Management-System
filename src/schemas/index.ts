import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid"),
  password: z.string().min(1, "Password wajib diisi"),
  rememberMe: z.boolean().optional(),
});

export const teacherRegisterSchema = z
  .object({
    name: z.string().trim().min(2, "Nama lengkap minimal 2 karakter").max(100),
    email: z.string().trim().email("Masukkan alamat email yang valid"),
    nipOrNuptk: z.string().trim().max(40).optional().or(z.literal("")),
    requestedSubjects: z
      .string()
      .trim()
      .min(2, "Sebutkan mata pelajaran yang Anda ajarkan")
      .max(200),
    lastEducation: z
      .string()
      .trim()
      .min(2, "Pendidikan terakhir wajib diisi")
      .max(100),
    phone: z.string().trim().max(30).optional().or(z.literal("")),
    notes: z.string().trim().max(500).optional().or(z.literal("")),
    password: z
      .string()
      .min(8, "Password minimal 8 karakter")
      .max(128, "Password maksimal 128 karakter"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Konfirmasi password tidak cocok",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Masukkan alamat email yang valid"),
});

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, "Password minimal 8 karakter").max(128),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Konfirmasi password tidak cocok",
    path: ["confirmPassword"],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Password saat ini wajib diisi"),
    newPassword: z.string().min(8, "Password baru minimal 8 karakter").max(128),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Konfirmasi password tidak cocok",
    path: ["confirmPassword"],
  });

export const studentCreateSchema = z
  .object({
    name: z.string().trim().min(2, "Nama lengkap minimal 2 karakter").max(100),
    email: z
      .string()
      .trim()
      .email("Format email tidak valid")
      .optional()
      .or(z.literal("")),
    nis: z.string().trim().min(3, "NIS wajib diisi (contoh: 12677)").max(30),
    nisn: z.string().trim().max(30).optional().or(z.literal("")),
    nik: z.string().trim().max(30).optional().or(z.literal("")),
    majorId: z.string().optional().or(z.literal("")),
    gradeLevelId: z.string().optional().or(z.literal("")),
    classroomId: z.string().optional().nullable(),
    cohortYear: z.coerce.number().int().min(2000).max(2100),
  })
  .refine(
    (d) =>
      Boolean(d.classroomId && d.classroomId.trim()) ||
      (Boolean(d.majorId && d.majorId.trim()) &&
        Boolean(d.gradeLevelId && d.gradeLevelId.trim())),
    {
      message: "Pilih kelas (atau tentukan jurusan dan tingkat secara manual)",
      path: ["classroomId"],
    }
  );

export const studentProfileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  birthPlace: z.string().trim().max(80).optional().or(z.literal("")),
  birthDate: z.string().optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  address: z.string().trim().max(400).optional().or(z.literal("")),
  bio: z.string().trim().max(1000).optional().or(z.literal("")),
  interests: z.string().trim().max(400).optional().or(z.literal("")),
  skills: z.string().trim().max(400).optional().or(z.literal("")),
});

export const teacherProfileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  nip: z.string().trim().max(40).optional().or(z.literal("")),
  nuptk: z.string().trim().max(40).optional().or(z.literal("")),
  phone: z.string().trim().max(30).optional().or(z.literal("")),
  lastEducation: z.string().trim().max(100).optional().or(z.literal("")),
  yearsExperience: z.coerce.number().int().min(0).max(60).optional().nullable(),
  bio: z.string().trim().max(1000).optional().or(z.literal("")),
});

const fileOrUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) =>
      val === "" ||
      val.startsWith("/api/files/") ||
      /^https?:\/\/.+/i.test(val),
    { message: "Masukkan tautan URL (http/https) atau unggah file yang valid" }
  )
  .optional()
  .or(z.literal(""));

export const achievementSchema = z.object({
  title: z.string().trim().min(2, "Judul pencapaian wajib diisi").max(160),
  description: z.string().trim().min(5, "Deskripsi wajib diisi").max(2000),
  category: z.enum([
    "COMPETITION",
    "PROGRAMMING",
    "DESIGN",
    "SPORTS",
    "ORGANIZATION",
    "TRAINING",
    "CERTIFICATION",
    "OTHER",
  ]),
  eventName: z.string().trim().min(2, "Nama kegiatan wajib diisi").max(160),
  achievedAt: z.string().min(1, "Tanggal pencapaian wajib diisi"),
  level: z.enum(["SCHOOL", "DISTRICT", "PROVINCE", "NATIONAL", "INTERNATIONAL"]),
  certificateUrl: z
    .string()
    .trim()
    .min(1, "Foto bukti sertifikat/prestasi wajib dilampirkan")
    .refine(
      (val) =>
        val.startsWith("http://") ||
        val.startsWith("https://") ||
        val.startsWith("/api/files/"),
      "Format foto bukti prestasi tidak valid"
    ),
  certificateName: z.string().trim().max(200).optional().or(z.literal("")),
});

export const assignmentCreateSchema = z.object({
  title: z.string().trim().min(2, "Judul tugas wajib diisi").max(180),
  description: z.string().trim().min(5, "Deskripsi wajib diisi").max(5000),
  instructions: z.string().trim().max(10000).optional().or(z.literal("")),
  subjectId: z.string().min(1, "Mata pelajaran wajib dipilih"),
  semesterId: z.string().min(1, "Semester wajib dipilih"),
  classroomIds: z.array(z.string()).min(1, "Pilih minimal satu kelas tujuan"),
  startAt: z.string().optional(),
  dueDate: z.string().min(1, "Deadline wajib diisi"),
  maxScore: z.coerce.number().min(1).max(1000).default(100),
  weight: z.coerce.number().min(0.1).max(10).default(1.0),
  assignmentType: z.enum(["HOMEWORK", "QUIZ", "PROJECT", "EXAM", "PRACTICE"]).default("HOMEWORK"),
  submissionType: z.enum(["BOTH", "FILE_ONLY", "TEXT_ONLY"]).default("BOTH"),
  latePolicy: z.enum(["DISALLOW", "ALLOW_WITH_PENALTY", "ALLOW_NO_PENALTY"]).default("ALLOW_WITH_PENALTY"),
  latePenaltyPercent: z.coerce.number().int().min(0).max(100).default(10),
  status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("PUBLISHED"),
  attachmentUrl: fileOrUrlSchema,
  attachmentName: z.string().trim().max(200).optional().or(z.literal("")),
});

export const submissionSchema = z.object({
  textAnswer: z.string().trim().max(30000).optional().or(z.literal("")),
  fileUrl: fileOrUrlSchema,
  fileName: z.string().trim().max(200).optional().or(z.literal("")),
  mimeType: z.string().trim().max(120).optional().or(z.literal("")),
  fileSize: z.coerce.number().int().min(0).optional(),
  isDraft: z.boolean().optional(),
});

export const gradeSchema = z.object({
  rawScore: z.coerce.number().min(0).max(1000),
  feedback: z.string().trim().max(5000).optional().or(z.literal("")),
  revisionRequested: z.boolean().default(false),
  reason: z.string().trim().max(300).optional().or(z.literal("")),
});

export const classroomSchema = z.object({
  name: z.string().trim().min(2, "Nama kelas wajib diisi").max(60),
  majorId: z.string().min(1),
  gradeLevelId: z.string().min(1),
  academicYearId: z.string().min(1),
  homeroomTeacherId: z.string().optional().nullable(),
  capacity: z.coerce.number().int().min(5).max(100).default(36),
});

export const subjectSchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  category: z.string().trim().max(60).optional().or(z.literal("")),
  majorId: z.string().optional().nullable(),
  defaultWeight: z.coerce.number().min(0.1).max(10).default(1.0),
});

export const roomSchema = z.object({
  code: z.string().trim().min(1, "Kode ruangan wajib diisi").max(30),
  name: z.string().trim().min(2, "Nama ruangan wajib diisi").max(80),
  floor: z.enum(["FLOOR_1", "FLOOR_2", "FLOOR_3", "OUTDOOR"]),
  capacity: z.coerce.number().int().min(1).max(1000).default(36),
  roomType: z.enum(["CLASSROOM", "LAB", "HALL", "MOSQUE_AREA", "LIBRARY", "OTHER"]),
  status: z.enum(["AVAILABLE", "OCCUPIED", "MAINTENANCE", "UNAVAILABLE"]).default("AVAILABLE"),
  description: z.string().trim().max(500).optional().or(z.literal("")),
});

export const roomScheduleSchema = z.object({
  roomId: z.string().min(1, "Ruangan wajib dipilih"),
  classroomId: z.string().min(1, "Kelas wajib dipilih"),
  subjectId: z.string().optional().nullable(),
  teacherId: z.string().optional().nullable(),
  semesterId: z.string().min(1),
  title: z.string().trim().max(120).optional().or(z.literal("")),
  scheduleDate: z.string().min(1),
  dayOfWeek: z.coerce.number().int().min(1).max(7),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, "Format jam HH:MM"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Format jam HH:MM"),
  isRecurring: z.boolean().default(true),
  scheduleType: z.enum(["CLASS", "EXAM", "ACTIVITY"]).default("CLASS"),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(2).max(180),
  content: z.string().trim().min(5).max(5000),
  attachmentUrl: z.string().trim().url().optional().or(z.literal("")),
  attachmentName: z.string().trim().max(200).optional().or(z.literal("")),
  targetType: z.enum([
    "ALL_SCHOOL",
    "ALL_STUDENTS",
    "ALL_TEACHERS",
    "MAJOR",
    "GRADE_LEVEL",
    "CLASSROOM",
    "TEACHER",
  ]),
  targetMajorId: z.string().optional().nullable(),
  targetGradeLevelId: z.string().optional().nullable(),
  targetClassroomId: z.string().optional().nullable(),
  targetTeacherId: z.string().optional().nullable(),
  priority: z.enum(["NORMAL", "IMPORTANT", "URGENT"]).default("NORMAL"),
  publishAt: z.string().optional().nullable(),
  expiresAt: z.string().optional().nullable(),
  isPublished: z.boolean().default(true),
});
