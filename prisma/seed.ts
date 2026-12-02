import "dotenv/config";
import { hashPassword } from "better-auth/crypto";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString || connectionString.includes("placeholder")) {
  throw new Error(
    "DATABASE_URL must be configured with a valid Neon PostgreSQL URL before running seed."
  );
}

const adapter = new PrismaNeon({ connectionString });
const prisma = new PrismaClient({ adapter });

async function ensureCredentialAccount(
  userId: string,
  hashedPassword: string
) {
  const existing = await prisma.account.findFirst({
    where: { userId, providerId: "credential" },
  });
  if (!existing) {
    await prisma.account.create({
      data: {
        userId,
        accountId: userId,
        providerId: "credential",
        password: hashedPassword,
      },
    });
  }
}

async function main() {
  console.log("[AMS Seed] Starting database seed (with simulated dev data)...");

  // 1. School Settings
  await prisma.schoolSetting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      schoolName: "SMK Negeri Akademik Nusantara",
      schoolAddress: "Jl. Pendidikan No. 12, Jakarta",
      schoolPhone: "(021) 555-0192",
      schoolEmail: "info@ams-school.sch.id",
      passingGrade: 75,
      latePenaltyDefault: 10,
      gradingWeights: {
        HOMEWORK: 0.2,
        QUIZ: 0.2,
        PROJECT: 0.25,
        EXAM: 0.25,
        PRACTICE: 0.1,
      },
      retentionDays: 365,
    },
  });

  // 2. Super Admin
  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@ams-school.sch.id";
  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD || "SuperAdmin123!";
  const adminName = process.env.SEED_ADMIN_NAME || "Kepala Sekolah (Admin)";

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { role: "SUPER_ADMIN", accountStatus: "ACTIVE" },
    create: {
      name: adminName,
      email: adminEmail,
      emailVerified: true,
      role: "SUPER_ADMIN",
      accountStatus: "ACTIVE",
      mustChangePassword: false,
    },
  });
  await ensureCredentialAccount(adminUser.id, await hashPassword(adminPassword));

  // 3. Majors (DKV, RPL, MP, AKL, BR)
  const majorDefs = [
    {
      code: "DKV",
      name: "Desain Komunikasi Visual",
      description: "Visual communication, graphic design, multimedia, and illustration.",
    },
    {
      code: "RPL",
      name: "Rekayasa Perangkat Lunak",
      description: "Software engineering, web/mobile development, and databases.",
    },
    {
      code: "MP",
      name: "Manajemen Perkantoran",
      description: "Office management, digital administration, and correspondence.",
    },
    {
      code: "AKL",
      name: "Akuntansi dan Keuangan Lembaga",
      description: "Financial accounting, taxation, and corporate bookkeeping.",
    },
    {
      code: "BR",
      name: "Bisnis Ritel",
      description: "Retail business operations, merchandising, and digital marketing.",
    },
  ];

  const majors: Record<string, string> = {};
  for (const m of majorDefs) {
    const rec = await prisma.major.upsert({
      where: { code: m.code },
      update: {},
      create: m,
    });
    majors[m.code] = rec.id;
  }

  // 4. Grade Levels (X, XI, XII)
  const gradeDefs = [
    { code: "X", order: 10, name: "Kelas X" },
    { code: "XI", order: 11, name: "Kelas XI" },
    { code: "XII", order: 12, name: "Kelas XII" },
  ];
  const grades: Record<string, string> = {};
  for (const g of gradeDefs) {
    const rec = await prisma.gradeLevel.upsert({
      where: { code: g.code },
      update: {},
      create: g,
    });
    grades[g.code] = rec.id;
  }

  // 5. Academic Years & Semesters (2024/2025 historical + 2025/2026 current)
  const prevYear = await prisma.academicYear.upsert({
    where: { name: "2024/2025" },
    update: {},
    create: {
      name: "2024/2025",
      startDate: new Date("2024-07-15"),
      endDate: new Date("2025-06-20"),
      isCurrent: false,
      isPublished: true,
      promotionApplied: true,
    },
  });

  const prevSem2 = await prisma.semester.upsert({
    where: {
      academicYearId_number: { academicYearId: prevYear.id, number: 2 },
    },
    update: {},
    create: {
      academicYearId: prevYear.id,
      name: "Genap",
      number: 2,
      startDate: new Date("2025-01-06"),
      endDate: new Date("2025-06-20"),
      isCurrent: false,
    },
  });

  const currentYear = await prisma.academicYear.upsert({
    where: { name: "2025/2026" },
    update: {},
    create: {
      name: "2025/2026",
      startDate: new Date("2025-07-14"),
      endDate: new Date("2026-06-20"),
      isCurrent: true,
      isPublished: true,
      promotionApplied: false,
    },
  });

  const semGanjil = await prisma.semester.upsert({
    where: {
      academicYearId_number: { academicYearId: currentYear.id, number: 1 },
    },
    update: {},
    create: {
      academicYearId: currentYear.id,
      name: "Ganjil",
      number: 1,
      startDate: new Date("2025-07-14"),
      endDate: new Date("2025-12-20"),
      isCurrent: true,
    },
  });

  await prisma.semester.upsert({
    where: {
      academicYearId_number: { academicYearId: currentYear.id, number: 2 },
    },
    update: {},
    create: {
      academicYearId: currentYear.id,
      name: "Genap",
      number: 2,
      startDate: new Date("2026-01-05"),
      endDate: new Date("2026-06-20"),
      isCurrent: false,
    },
  });

  // 6. School Rooms (Floor 1, Floor 2, Floor 3, Outdoor)
  const roomDefs = [
    // Floor 1: 103, 104, 105, 106, 107
    { code: "103", name: "Ruang 103", floor: "FLOOR_1" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "104", name: "Ruang 104", floor: "FLOOR_1" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "105", name: "Ruang 105", floor: "FLOOR_1" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "106", name: "Ruang 106", floor: "FLOOR_1" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "107", name: "Ruang 107", floor: "FLOOR_1" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    // Floor 2: 202, 203, 204, 205, 206A, 206B, 207
    { code: "202", name: "Ruang 202", floor: "FLOOR_2" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "203", name: "Ruang 203", floor: "FLOOR_2" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "204", name: "Ruang 204", floor: "FLOOR_2" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "205", name: "Ruang 205", floor: "FLOOR_2" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "206A", name: "Lab 206A", floor: "FLOOR_2" as const, roomType: "LAB" as const, capacity: 32 },
    { code: "206B", name: "Lab 206B", floor: "FLOOR_2" as const, roomType: "LAB" as const, capacity: 32 },
    { code: "207", name: "Ruang 207", floor: "FLOOR_2" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    // Floor 3: 301, 302A, 302B, 303, 304, 305, 306, 307, 308
    { code: "301", name: "Ruang 301", floor: "FLOOR_3" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "302A", name: "Lab 302A", floor: "FLOOR_3" as const, roomType: "LAB" as const, capacity: 32 },
    { code: "302B", name: "Lab 302B", floor: "FLOOR_3" as const, roomType: "LAB" as const, capacity: 32 },
    { code: "303", name: "Ruang 303", floor: "FLOOR_3" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "304", name: "Ruang 304", floor: "FLOOR_3" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "305", name: "Ruang 305", floor: "FLOOR_3" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "306", name: "Ruang 306", floor: "FLOOR_3" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "307", name: "Ruang 307", floor: "FLOOR_3" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    { code: "308", name: "Ruang 308", floor: "FLOOR_3" as const, roomType: "CLASSROOM" as const, capacity: 36 },
    // Outdoor: Panggung, Atas Masjid, Bawah Masjid, Perpustakaan
    { code: "PANGGUNG", name: "Panggung", floor: "OUTDOOR" as const, roomType: "HALL" as const, capacity: 150 },
    { code: "ATAS_MASJID", name: "Atas Masjid", floor: "OUTDOOR" as const, roomType: "MOSQUE_AREA" as const, capacity: 100 },
    { code: "BAWAH_MASJID", name: "Bawah Masjid", floor: "OUTDOOR" as const, roomType: "MOSQUE_AREA" as const, capacity: 100 },
    { code: "PERPUSTAKAAN", name: "Perpustakaan", floor: "OUTDOOR" as const, roomType: "LIBRARY" as const, capacity: 45 },
  ];

  const rooms: Record<string, string> = {};
  for (const r of roomDefs) {
    const rec = await prisma.schoolRoom.upsert({
      where: { code: r.code },
      update: {},
      create: {
        ...r,
        status: "AVAILABLE",
      },
    });
    rooms[r.code] = rec.id;
  }

  // 7. Subjects
  const subjectDefs = [
    { code: "MTK", name: "Matematika", category: "Umum", defaultWeight: 1.0 },
    { code: "BIN", name: "Bahasa Indonesia", category: "Umum", defaultWeight: 1.0 },
    { code: "ING", name: "Bahasa Inggris", category: "Umum", defaultWeight: 1.0 },
    { code: "PWPB", name: "Pemrograman Web & Perangkat Bergerak", category: "Kejuruan", majorId: majors.RPL, defaultWeight: 1.2 },
    { code: "BDT", name: "Basis Data", category: "Kejuruan", majorId: majors.RPL, defaultWeight: 1.1 },
    { code: "DGP", name: "Desain Grafis Percetakan", category: "Kejuruan", majorId: majors.DKV, defaultWeight: 1.2 },
  ];
  const subjects: Record<string, string> = {};
  for (const s of subjectDefs) {
    const rec = await prisma.subject.upsert({
      where: { code: s.code },
      update: {},
      create: s,
    });
    subjects[s.code] = rec.id;
  }

  // 8. Simulated Teacher Account (Active) + 1 Pending Registration
  const teacherPass = await hashPassword("Teacher123!");
  const teacherUser = await prisma.user.upsert({
    where: { email: "budi.santoso@ams-school.sch.id" },
    update: {},
    create: {
      name: "Budi Santoso, S.Kom.",
      email: "budi.santoso@ams-school.sch.id",
      emailVerified: true,
      role: "TEACHER",
      accountStatus: "ACTIVE",
    },
  });
  await ensureCredentialAccount(teacherUser.id, teacherPass);

  const teacher = await prisma.teacher.upsert({
    where: { userId: teacherUser.id },
    update: {},
    create: {
      userId: teacherUser.id,
      nip: "198905122015031002",
      phone: "081234567890",
      lastEducation: "S1 Teknik Informatika",
      yearsExperience: 9,
      specialtySubjects: "Pemrograman Web, Basis Data",
      bio: "Guru produktif Rekayasa Perangkat Lunak yang berfokus pada pengembangan web modern.",
    },
  });

  // Pending teacher registration for Super Admin testing
  const pendingTeacherUser = await prisma.user.upsert({
    where: { email: "siti.aminah@ams-school.sch.id" },
    update: {},
    create: {
      name: "Siti Aminah, M.Pd.",
      email: "siti.aminah@ams-school.sch.id",
      emailVerified: true,
      role: "TEACHER",
      accountStatus: "PENDING",
    },
  });
  await ensureCredentialAccount(pendingTeacherUser.id, teacherPass);
  await prisma.teacherRegistration.upsert({
    where: { userId: pendingTeacherUser.id },
    update: {},
    create: {
      userId: pendingTeacherUser.id,
      nipOrNuptk: "199208172019032004",
      requestedSubjects: "Matematika",
      lastEducation: "S2 Pendidikan Matematika",
      phone: "081299887766",
      notes: "Mengajar matematika terapan untuk kelas X dan XI.",
      status: "PENDING",
    },
  });

  // 9. Variable Classrooms per major & grade (2025/2026 + historical 2024/2025)
  const oldClassXRpl1 = await prisma.classroom.upsert({
    where: { name_academicYearId: { name: "X RPL 1", academicYearId: prevYear.id } },
    update: {},
    create: {
      name: "X RPL 1",
      majorId: majors.RPL,
      gradeLevelId: grades.X,
      academicYearId: prevYear.id,
      capacity: 36,
    },
  });

  const classroomSpecs = [
    { name: "X RPL 1", major: "RPL", grade: "X" },
    { name: "X RPL 2", major: "RPL", grade: "X" },
    { name: "X DKV 1", major: "DKV", grade: "X" },
    { name: "X MP 1", major: "MP", grade: "X" },
    { name: "X AKL 1", major: "AKL", grade: "X" },
    { name: "X BR 1", major: "BR", grade: "X" },
    { name: "XI RPL 1", major: "RPL", grade: "XI" },
    { name: "XI DKV 1", major: "DKV", grade: "XI" },
    { name: "XII RPL 1", major: "RPL", grade: "XII" },
  ];

  const classrooms: Record<string, string> = {};
  for (const c of classroomSpecs) {
    const rec = await prisma.classroom.upsert({
      where: {
        name_academicYearId: { name: c.name, academicYearId: currentYear.id },
      },
      update: {},
      create: {
        name: c.name,
        majorId: majors[c.major],
        gradeLevelId: grades[c.grade],
        academicYearId: currentYear.id,
        homeroomTeacherId: c.name === "XI RPL 1" ? teacher.id : null,
        capacity: 36,
      },
    });
    classrooms[c.name] = rec.id;
  }

  // Assign Teacher to X RPL 1 & XI RPL 1
  for (const pair of [
    { subj: "PWPB", cls: "XI RPL 1" },
    { subj: "BDT", cls: "XI RPL 1" },
    { subj: "PWPB", cls: "X RPL 1" },
  ]) {
    await prisma.teacherAssignment.upsert({
      where: {
        teacherId_subjectId_classroomId_academicYearId: {
          teacherId: teacher.id,
          subjectId: subjects[pair.subj],
          classroomId: classrooms[pair.cls],
          academicYearId: currentYear.id,
        },
      },
      update: {},
      create: {
        teacherId: teacher.id,
        subjectId: subjects[pair.subj],
        classroomId: classrooms[pair.cls],
        academicYearId: currentYear.id,
      },
    });
  }

  // 10. Simulated Student Accounts
  const studentPass = await hashPassword("Student123!");
  const studentUser = await prisma.user.upsert({
    where: { email: "alya.putri@student.ams-school.sch.id" },
    update: {},
    create: {
      name: "Alya Putri Ramadhani",
      email: "alya.putri@student.ams-school.sch.id",
      emailVerified: true,
      role: "STUDENT",
      accountStatus: "ACTIVE",
      mustChangePassword: false,
    },
  });
  await ensureCredentialAccount(studentUser.id, studentPass);

  const student = await prisma.student.upsert({
    where: { userId: studentUser.id },
    update: {},
    create: {
      userId: studentUser.id,
      nis: "12677",
      nisn: "0081234567",
      majorId: majors.RPL,
      gradeLevelId: grades.XI,
      classroomId: classrooms["XI RPL 1"],
      cohortYear: 2024,
      birthPlace: "Jakarta",
      birthDate: new Date("2008-04-12"),
      phone: "081345678901",
      bio: "Siswa XI RPL 1 yang tertarik pada web engineering dan UI design.",
      interests: "Web Development, UI/UX, Lomba LKS",
      skills: "TypeScript, Next.js, Figma",
      status: "ACTIVE",
    },
  });

  // Historical class record (2024/2025 -> promoted to XI RPL 1)
  const existingHist = await prisma.studentClassHistory.count({
    where: { studentId: student.id },
  });
  if (existingHist === 0) {
    await prisma.studentClassHistory.createMany({
      data: [
        {
          studentId: student.id,
          classroomId: oldClassXRpl1.id,
          academicYearId: prevYear.id,
          gradeLevelId: grades.X,
          majorId: majors.RPL,
          status: "PROMOTED",
          isLatest: false,
          notes: "Naik kelas dari X RPL 1 (2024/2025)",
        },
        {
          studentId: student.id,
          classroomId: classrooms["XI RPL 1"],
          academicYearId: currentYear.id,
          gradeLevelId: grades.XI,
          majorId: majors.RPL,
          status: "ACTIVE",
          isLatest: true,
        },
      ],
    });
  }

  // 11. Sample Assignment, Submission, Grade, Achievement & Room Schedule
  const existingAsgCount = await prisma.assignment.count();
  if (existingAsgCount === 0) {
    const dueFuture = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const duePast = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

    const asg1 = await prisma.assignment.create({
      data: {
        teacherId: teacher.id,
        subjectId: subjects.PWPB,
        semesterId: semGanjil.id,
        title: "[Simulasi] Desain ERD Sistem Akademik",
        description:
          "Rancang Entity Relationship Diagram ternormalisasi minimal 6 entitas utama.",
        instructions:
          "Kumpulkan file PDF ERD beserta penjelasan singkat relasi antar tabel.",
        dueDate: duePast,
        maxScore: 100,
        weight: 1.0,
        assignmentType: "PROJECT",
        submissionType: "BOTH",
        latePolicy: "ALLOW_WITH_PENALTY",
        status: "PUBLISHED",
        classes: {
          create: [
            { classroomId: classrooms["XI RPL 1"] },
            { classroomId: classrooms["X RPL 1"] },
          ],
        },
      },
    });

    await prisma.assignment.create({
      data: {
        teacherId: teacher.id,
        subjectId: subjects.BDT,
        semesterId: semGanjil.id,
        title: "[Simulasi] Query SQL Join & Agregasi",
        description:
          "Kerjakan 5 studi kasus query SELECT dengan JOIN dan GROUP BY.",
        instructions: "Tulis jawaban SQL langsung pada form atau unggah PDF.",
        dueDate: dueFuture,
        maxScore: 100,
        weight: 1.0,
        assignmentType: "HOMEWORK",
        submissionType: "BOTH",
        latePolicy: "ALLOW_WITH_PENALTY",
        status: "PUBLISHED",
        classes: {
          create: [{ classroomId: classrooms["XI RPL 1"] }],
        },
      },
    });

    // Historical graded assignment in previous semester so Academic History has real data
    const prevAsg = await prisma.assignment.create({
      data: {
        teacherId: teacher.id,
        subjectId: subjects.PWPB,
        semesterId: prevSem2.id,
        title: "[Simulasi] Proyek Dasar HTML & CSS",
        description: "Membuat landing page profil sekolah responsif.",
        dueDate: new Date("2025-05-15"),
        maxScore: 100,
        weight: 1.0,
        assignmentType: "PROJECT",
        status: "PUBLISHED",
        classes: {
          create: [{ classroomId: oldClassXRpl1.id }],
        },
      },
    });

    const sub1 = await prisma.submission.create({
      data: {
        assignmentId: asg1.id,
        studentId: student.id,
        classroomId: classrooms["XI RPL 1"],
        textAnswer: "ERD sudah dinormalisasi sampai 3NF dengan relasi foreign key lengkap.",
        status: "GRADED",
        isLate: false,
        submittedAt: new Date(duePast.getTime() - 12 * 3600 * 1000),
      },
    });

    const grade1 = await prisma.grade.create({
      data: {
        submissionId: sub1.id,
        assignmentId: asg1.id,
        studentId: student.id,
        subjectId: subjects.PWPB,
        semesterId: semGanjil.id,
        gradedById: teacher.id,
        rawScore: 92,
        finalScore: 92,
        feedback: "Struktur relasi sangat rapi dan indeks foreign key sudah tepat.",
      },
    });

    await prisma.gradeHistory.create({
      data: {
        gradeId: grade1.id,
        previousScore: null,
        newScore: 92,
        newFeedback: "Struktur relasi sangat rapi dan indeks foreign key sudah tepat.",
        changedById: teacherUser.id,
        reason: "Penilaian awal",
      },
    });

    const prevSub = await prisma.submission.create({
      data: {
        assignmentId: prevAsg.id,
        studentId: student.id,
        classroomId: oldClassXRpl1.id,
        textAnswer: "Landing page telah diimplementasikan menggunakan Flexbox dan Grid.",
        status: "GRADED",
        isLate: false,
        submittedAt: new Date("2025-05-14"),
      },
    });

    await prisma.grade.create({
      data: {
        submissionId: prevSub.id,
        assignmentId: prevAsg.id,
        studentId: student.id,
        subjectId: subjects.PWPB,
        semesterId: prevSem2.id,
        gradedById: teacher.id,
        rawScore: 89,
        finalScore: 89,
        feedback: "Layout responsif berjalan baik.",
      },
    });
  }

  const existingAch = await prisma.achievement.count({
    where: { studentId: student.id },
  });
  if (existingAch === 0) {
    await prisma.achievement.create({
      data: {
        studentId: student.id,
        title: "Juara 2 LKS Web Technology Tingkat Kota",
        description:
          "Membangun aplikasi layanan publik responsif dalam waktu 6 jam.",
        category: "PROGRAMMING",
        eventName: "Lomba Kompetensi Siswa SMK 2025",
        achievedAt: new Date("2025-09-20"),
        level: "DISTRICT",
        verificationStatus: "VERIFIED",
        verifiedById: adminUser.id,
        verifiedAt: new Date(),
        verificationNotes: "Sertifikat terverifikasi oleh Wakil Kesiswaan.",
      },
    });
  }

  const existingSched = await prisma.roomSchedule.count();
  if (existingSched === 0) {
    await prisma.roomSchedule.create({
      data: {
        roomId: rooms["206A"],
        classroomId: classrooms["XI RPL 1"],
        subjectId: subjects.PWPB,
        teacherId: teacher.id,
        semesterId: semGanjil.id,
        title: "Pemrograman Web & Perangkat Bergerak",
        scheduleDate: new Date("2025-07-14"),
        dayOfWeek: 1,
        startTime: "07:30",
        endTime: "09:45",
        startMinutes: 450,
        endMinutes: 585,
        isRecurring: true,
        scheduleType: "CLASS",
        status: "ACTIVE",
        createdById: adminUser.id,
      },
    });
  }

  const existingAnn = await prisma.announcement.count();
  if (existingAnn === 0) {
    await prisma.announcement.create({
      data: {
        createdById: adminUser.id,
        title: "Selamat Datang di Academic Management System (Simulasi)",
        content:
          "Seluruh tugas, pengumpulan, jadwal ruangan, dan buku nilai kini terintegrasi dalam satu platform sekolah.",
        targetType: "ALL_SCHOOL",
        priority: "IMPORTANT",
        isPublished: true,
      },
    });
  }

  console.log("[AMS Seed] Completed successfully.");
  console.log(`  Super Admin : ${adminEmail} / ${adminPassword}`);
  console.log(`  Teacher     : budi.santoso@ams-school.sch.id / Teacher123!`);
  console.log(`  Student     : alya.putri@student.ams-school.sch.id / Student123!`);
}

main()
  .catch((err) => {
    console.error("[AMS Seed] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
