import type { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.ts';
import { analyzeSentiment } from '../lib/aiAlgorithms.ts';

const CURRENT_SEED_VERSION = 'bca_ds_v2';

/**
 * Idempotent seed routine for GM University Smart Campus (Davangere, Karnataka).
 * Tailored for BCA Data Science (Semester 1, School of Computer Applications).
 * Upgrades older seed versions in-place so existing local DBs pick up curriculum changes cleanly.
 */
export function seedDatabase(db: DatabaseSync): void {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
  const versionRow = db
    .prepare("SELECT value FROM campus_settings WHERE key = 'seed_version'")
    .get() as { value: string } | undefined;

  if (existing.cnt > 0 && versionRow?.value === CURRENT_SEED_VERSION) {
    return;
  }

  const now = new Date().toISOString();

  if (existing.cnt > 0 && versionRow?.value !== CURRENT_SEED_VERSION) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN TRANSACTION;');
    try {
      const tablesToClear = [
        'ai_audit_logs',
        'content_studio',
        'resource_bookings',
        'resources',
        'event_registrations',
        'events',
        'careers',
        'feedback',
        'study_library',
        'chat_messages',
        'faq_knowledge_base',
        'attendance',
        'marks',
        'subjects',
        'users',
      ];
      for (const tbl of tablesToClear) {
        db.exec(`DELETE FROM ${tbl};`);
      }
      db.exec('DELETE FROM sqlite_sequence;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      db.exec('PRAGMA foreign_keys = ON;');
      throw err;
    }
    db.exec('PRAGMA foreign_keys = ON;');
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    // 1. Campus Settings
    const insertSetting = db.prepare('INSERT OR REPLACE INTO campus_settings (key, value) VALUES (?, ?)');
    insertSetting.run('attendance_threshold_pct', '75');
    insertSetting.run('ai_mode', process.env.AI_MODE || 'auto');
    insertSetting.run('seed_version', CURRENT_SEED_VERSION);

    // 2. Demo & Campus Users (1 Admin, 6 Faculty, 30 BCA Data Science Students)
    const insertUser = db.prepare(`
      INSERT INTO users (
        name, email, password_hash, role, usn_or_emp_id, department,
        semester, cgpa, skills_json, interests, preferred_domain, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const studentHash = hashPassword('student123');
    const facultyHash = hashPassword('faculty123');
    const adminHash = hashPassword('admin123');

    // Admin (id = 1)
    insertUser.run(
      'Dr. Swetha',
      'admin@gmu.edu.in',
      adminHash,
      'admin',
      'ADM-GMU-001',
      'School of Computer Applications',
      0,
      0,
      '[]',
      'Academic Governance, Data Science Curriculum & AI Transformation',
      'Higher Education Analytics',
      now
    );

    // 6 Faculty matching BCA Data Science Semester 1 Subject Allocation (ids 2..7)
    const facultySeed = [
      ['Basavaraj G V', 'basavaraj.gv@gmu.edu.in', 'EMP-GMU-104', 'AI & Data Science'],
      ['Dr. Shivanna G B / Dr. Roopa M V', 'shivanna.roopa@gmu.edu.in', 'EMP-GMU-108', 'Languages'],
      ['Mrs. Nazima Begum Boudiwale', 'nazima.b@gmu.edu.in', 'EMP-GMU-112', 'English & Communication'],
      ['Ms. Kavya R Sarathi', 'kavya.sarathi@gmu.edu.in', 'EMP-GMU-116', 'Computer Applications'],
      ['Ms. Sushmitha M', 'sushmitha.m@gmu.edu.in', 'EMP-GMU-120', 'Computer Applications'],
      ['Mrs. Chetana Amboji', 'chetana.amboji@gmu.edu.in', 'EMP-GMU-124', 'Mathematics'],
    ];
    const facultyIds: number[] = [];
    for (const [name, email, empId, dept] of facultySeed) {
      const info = insertUser.run(
        name, email, facultyHash, 'faculty', empId, dept,
        0, 0, JSON.stringify(['Teaching', 'Research', 'Data Science', 'Curriculum Design']),
        'Pedagogy and BCA Data Science Student Mentoring', dept, now
      );
      facultyIds.push(Number(info.lastInsertRowid));
    }

    // 30 BCA Data Science Students (ids 8..37)
    const studentProfiles: Array<{
      name: string;
      email: string;
      usn: string;
      cgpa: number;
      skills: string[];
      interests: string;
      domain: string;
      tier: 'high' | 'avg' | 'shortage' | 'risk';
    }> = [
      { name: 'Sai kiran rao', email: 'saikiran.rao@gmu.edu.in', usn: '1GM25DS001', cgpa: 8.6, skills: ['C Programming', 'Linux', 'Python', 'SQL', 'Statistics', 'Data Visualization'], interests: 'Data science, AI assistants, and campus analytics projects', domain: 'Data & Analytics', tier: 'high' },
      { name: 'Ananya Hegde', email: 'ananya.hegde@gmu.edu.in', usn: '1GM25DS002', cgpa: 9.1, skills: ['Python', 'Statistics', 'Machine Learning', 'Linux', 'Git'], interests: 'Predictive modeling and campus automation', domain: 'Artificial Intelligence', tier: 'high' },
      { name: 'Karthik Gowda', email: 'karthik.gowda@gmu.edu.in', usn: '1GM25DS003', cgpa: 5.9, skills: ['C Programming', 'HTML/CSS'], interests: 'Web dashboards and coding fundamentals', domain: 'Software Engineering', tier: 'risk' },
      { name: 'Sneha Patil', email: 'sneha.patil@gmu.edu.in', usn: '1GM25DS004', cgpa: 8.2, skills: ['Data Visualization', 'SQL', 'HTML/CSS', 'Figma'], interests: 'Analytics dashboards and UI design systems', domain: 'Product & Design', tier: 'high' },
      { name: 'Rohan Kulkarni', email: 'rohan.kulkarni@gmu.edu.in', usn: '1GM25DS005', cgpa: 6.1, skills: ['Linux', 'Networking', 'C Programming'], interests: 'Linux administration and cybersecurity', domain: 'Cybersecurity', tier: 'risk' },
      { name: 'Divya Shetty', email: 'divya.shetty@gmu.edu.in', usn: '1GM25DS006', cgpa: 8.8, skills: ['Python', 'Pandas', 'SQL', 'Excel', 'Statistics'], interests: 'Business intelligence and data storytelling', domain: 'Data & Analytics', tier: 'high' },
      { name: 'Pranav Joshi', email: 'pranav.joshi@gmu.edu.in', usn: '1GM25DS007', cgpa: 7.4, skills: ['C Programming', 'Linux', 'Algorithms', 'Git'], interests: 'Systems programming and competitive coding', domain: 'Software Engineering', tier: 'avg' },
      { name: 'Meghana Rao', email: 'meghana.rao@gmu.edu.in', usn: '1GM25DS008', cgpa: 8.9, skills: ['Python', 'NLP', 'Statistics', 'Mathematics'], interests: 'Kannada and English natural language processing', domain: 'Artificial Intelligence', tier: 'high' },
      { name: 'Aditya Deshmukh', email: 'aditya.d@gmu.edu.in', usn: '1GM25DS009', cgpa: 7.2, skills: ['SQL', 'C Programming', 'REST APIs'], interests: 'Database engineering and backend APIs', domain: 'Data & Analytics', tier: 'avg' },
      { name: 'Kavya Nayak', email: 'kavya.nayak@gmu.edu.in', usn: '1GM25DS010', cgpa: 8.4, skills: ['Figma', 'User Research', 'HTML/CSS', 'Data Visualization'], interests: 'Human-centered analytics interfaces', domain: 'Product & Design', tier: 'high' },
      { name: 'Siddharth Bhat', email: 'siddharth.bhat@gmu.edu.in', usn: '1GM25DS011', cgpa: 7.6, skills: ['Linux', 'Docker', 'AWS', 'Python'], interests: 'Linux cloud servers and DevOps automation', domain: 'Cloud & DevOps', tier: 'avg' },
      { name: 'Pooja Kamath', email: 'pooja.kamath@gmu.edu.in', usn: '1GM25DS012', cgpa: 7.9, skills: ['Python', 'Scikit-Learn', 'Statistics', 'Mathematics'], interests: 'Statistical modeling and machine learning', domain: 'Data & Analytics', tier: 'avg' },
      { name: 'Nikhil Biradar', email: 'nikhil.biradar@gmu.edu.in', usn: '1GM25DS013', cgpa: 5.7, skills: ['C Programming'], interests: 'IoT sensors and data logging', domain: 'IoT & Hardware', tier: 'risk' },
      { name: 'Shreya Kulkarni', email: 'shreya.k@gmu.edu.in', usn: '1GM25DS014', cgpa: 8.5, skills: ['React', 'TypeScript', 'SQL', 'Python'], interests: 'Full stack data applications', domain: 'Software Engineering', tier: 'high' },
      { name: 'Varun Reddy', email: 'varun.reddy@gmu.edu.in', usn: '1GM25DS015', cgpa: 7.1, skills: ['Linux', 'Networking', 'Python'], interests: 'Network security and Linux forensics', domain: 'Cybersecurity', tier: 'shortage' },
      { name: 'Tanvi Prabhu', email: 'tanvi.prabhu@gmu.edu.in', usn: '1GM25DS016', cgpa: 8.3, skills: ['Python', 'Tableau', 'SQL', 'Data Visualization'], interests: 'BI analytics and dashboard storytelling', domain: 'Data & Analytics', tier: 'high' },
      { name: 'Abhishek Gowda', email: 'abhishek.g@gmu.edu.in', usn: '1GM25DS017', cgpa: 7.5, skills: ['C Programming', 'JavaScript', 'Git'], interests: 'Web apps and data APIs', domain: 'Software Engineering', tier: 'avg' },
      { name: 'Nandini Murthy', email: 'nandini.m@gmu.edu.in', usn: '1GM25DS018', cgpa: 8.7, skills: ['Python', 'Machine Learning', 'Statistics', 'Research'], interests: 'Applied AI research and data science', domain: 'Artificial Intelligence', tier: 'high' },
      { name: 'Darshan Angadi', email: 'darshan.a@gmu.edu.in', usn: '1GM25DS019', cgpa: 6.9, skills: ['C Programming', 'Linux'], interests: 'Edge computing and telemetry', domain: 'IoT & Hardware', tier: 'avg' },
      { name: 'Rashmi Chavan', email: 'rashmi.c@gmu.edu.in', usn: '1GM25DS020', cgpa: 7.8, skills: ['SQL', 'Communication', 'Excel', 'Statistics'], interests: 'Business analytics and product metrics', domain: 'Business & Management', tier: 'avg' },
      { name: 'Tejas Hiremath', email: 'tejas.h@gmu.edu.in', usn: '1GM25DS021', cgpa: 7.3, skills: ['Python', 'SQL', 'Firebase'], interests: 'Data-backed mobile apps', domain: 'Mobile Engineering', tier: 'avg' },
      { name: 'Bhavana Shenoy', email: 'bhavana.s@gmu.edu.in', usn: '1GM25DS022', cgpa: 8.9, skills: ['Python', 'SQL', 'PyTorch', 'Statistics', 'Mathematics'], interests: 'Computer vision and statistical inference', domain: 'Artificial Intelligence', tier: 'high' },
      { name: 'Harsha Acharya', email: 'harsha.a@gmu.edu.in', usn: '1GM25DS023', cgpa: 7.0, skills: ['Linux', 'Bash', 'Git', 'C Programming'], interests: 'Shell scripting and Linux administration', domain: 'Cloud & DevOps', tier: 'shortage' },
      { name: 'Keerthana Pai', email: 'keerthana.pai@gmu.edu.in', usn: '1GM25DS024', cgpa: 8.1, skills: ['JavaScript', 'React', 'SQL'], interests: 'Interactive analytics portals', domain: 'Software Engineering', tier: 'high' },
      { name: 'Manoj Gowda', email: 'manoj.gowda@gmu.edu.in', usn: '1GM25DS025', cgpa: 5.5, skills: ['Excel', 'HTML/CSS'], interests: 'Digital business analytics', domain: 'Business & Management', tier: 'risk' },
      { name: 'Pallavi Desai', email: 'pallavi.desai@gmu.edu.in', usn: '1GM25DS026', cgpa: 7.7, skills: ['Python', 'Data Visualization', 'SQL', 'Statistics'], interests: 'Healthcare data analytics', domain: 'Data & Analytics', tier: 'avg' },
      { name: 'Chirag Shetty', email: 'chirag.shetty@gmu.edu.in', usn: '1GM25DS027', cgpa: 7.4, skills: ['C Programming', 'SQL', 'Algorithms'], interests: 'Database indexing and backend tools', domain: 'Software Engineering', tier: 'avg' },
      { name: 'Spoorthi Bhat', email: 'spoorthi.bhat@gmu.edu.in', usn: '1GM25DS028', cgpa: 8.6, skills: ['Python', 'NLP', 'Communication', 'Statistics'], interests: 'EdTech AI tutors and analytics', domain: 'Artificial Intelligence', tier: 'high' },
      { name: 'Yashwanth Naik', email: 'yashwanth.n@gmu.edu.in', usn: '1GM25DS029', cgpa: 6.3, skills: ['C Programming', 'SQL', 'Linux'], interests: 'Database administration', domain: 'Data & Analytics', tier: 'shortage' },
      { name: 'Rekha Mallikarjun', email: 'rekha.m@gmu.edu.in', usn: '1GM25DS030', cgpa: 8.0, skills: ['Figma', 'Data Visualization', 'Excel'], interests: 'Visual analytics design', domain: 'Product & Design', tier: 'avg' },
    ];

    const studentRows: Array<{ id: number; tier: 'high' | 'avg' | 'shortage' | 'risk'; name: string }> = [];
    for (const s of studentProfiles) {
      const info = insertUser.run(
        s.name, s.email, studentHash, 'student', s.usn, 'BCA - Data Science',
        1, s.cgpa, JSON.stringify(s.skills), s.interests, s.domain, now
      );
      studentRows.push({ id: Number(info.lastInsertRowid), tier: s.tier, name: s.name });
    }

    // 3. 6 Subjects — Exact BCA Data Science Semester 1 Subject & Faculty Allocation
    const insertSubject = db.prepare(`
      INSERT INTO subjects (
        code, short_code, name, semester, credits,
        lecture_hours, tutorial_hours, practical_hours, faculty_id, department
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const subjectsSeed: Array<[string, string, string, number, number, number, number, number, number, string]> = [
      ['UL26FHK11/H13', 'K/H', 'Ksheera Kannada / Katha Sourabha', 1, 2, 2, 0, 0, facultyIds[1], 'Languages'],
      ['UL26FHE12', 'ENG', 'English Insight', 1, 2, 2, 0, 0, facultyIds[2], 'English & Communication'],
      ['UC26CA1104', 'LINUX', 'Introduction to Linux with Practice', 1, 4, 2, 1, 2, facultyIds[3], 'Computer Applications'],
      ['UC26CA1105', 'C', 'Programming in C', 1, 3, 2, 0, 2, facultyIds[4], 'Computer Applications'],
      ['UC26CA1106', 'MF', 'Mathematical Foundation', 1, 3, 2, 0, 2, facultyIds[5], 'Mathematics'],
      ['UG26AI1101', 'AI', 'Introduction to AI', 1, 3, 2, 1, 0, facultyIds[0], 'AI & Data Science'],
    ];
    const subjectIds: number[] = [];
    for (const [code, shortCode, name, sem, credits, l, t, p, fid, dept] of subjectsSeed) {
      const info = insertSubject.run(code, shortCode, name, sem, credits, l, t, p, fid, dept);
      subjectIds.push(Number(info.lastInsertRowid));
    }

    // 4. Marks across 3 assessments for all 30 students and 6 subjects
    const insertMarks = db.prepare(`
      INSERT INTO marks (student_id, subject_id, assessment_name, internal_marks, internal_max, exam_marks, exam_max, semester, recorded_at)
      VALUES (?, ?, ?, ?, 50, ?, 100, 1, ?)
    `);
    const assessments = ['IA-1', 'IA-2', 'Semester End'];
    studentRows.forEach((stu, sIdx) => {
      subjectIds.forEach((subId, subIdx) => {
        assessments.forEach((assess, aIdx) => {
          const jitter = ((sIdx * 7 + subIdx * 5 + aIdx * 3) % 13) - 6;
          let baseInternal = 39;
          let baseExam = 78;
          if (stu.tier === 'avg') {
            baseInternal = 32;
            baseExam = 64;
          } else if (stu.tier === 'shortage') {
            baseInternal = 29;
            baseExam = 58;
          } else if (stu.tier === 'risk') {
            baseInternal = subIdx % 2 === 0 ? 15 : 21;
            baseExam = subIdx % 2 === 0 ? 31 : 40;
          }
          const internal = Math.max(8, Math.min(49, baseInternal + Math.round(jitter * 0.5) + aIdx));
          const exam = Math.max(18, Math.min(97, baseExam + jitter + aIdx * 2));
          insertMarks.run(stu.id, subId, assess, internal, exam, now);
        });
      });
    });

    // 5. 60 Days of Attendance Records
    const insertAtt = db.prepare(`
      INSERT INTO attendance (student_id, subject_id, date, status, marked_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const baseDate = new Date('2026-09-15T09:00:00Z');
    const dates: string[] = [];
    for (let d = 0; d < 60; d++) {
      const dt = new Date(baseDate.getTime() + d * 86400000);
      dates.push(dt.toISOString().slice(0, 10));
    }

    studentRows.forEach((stu, sIdx) => {
      dates.forEach((dateStr, dIdx) => {
        const sub1 = subjectIds[dIdx % 6];
        const sub2 = subjectIds[(dIdx + 2) % 6];
        for (const subId of [sub1, sub2]) {
          let absentModulo = 10;
          if (stu.tier === 'avg') absentModulo = 6;
          else if (stu.tier === 'shortage') absentModulo = 3;
          else if (stu.tier === 'risk') absentModulo = 3;

          const isAbsent =
            stu.tier === 'risk'
              ? (dIdx + sIdx + subId) % 3 === 0 || (dIdx + subId) % 7 === 0
              : (dIdx + sIdx + subId) % absentModulo === 0;
          insertAtt.run(stu.id, subId, dateStr, isAbsent ? 'absent' : 'present', facultyIds[0], now);
        }
      });
    });

    // 6. 22 GM University Davangere FAQs (tailored for BCA Data Science, School of Computer Applications)
    const insertFaq = db.prepare(`
      INSERT INTO faq_knowledge_base (question, answer, category, office_contact, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const faqsSeed = [
      [
        'What are the Semester 1 subjects, credits, and faculty for BCA Data Science?',
        'BCA Data Science Semester 1 comprises 6 courses (17 total credits): Ksheera Kannada / Katha Sourabha (UL26FHK11/H13, 2 Cr — Dr. Shivanna G B / Dr. Roopa M V), English Insight (UL26FHE12, 2 Cr — Mrs. Nazima Begum Boudiwale), Introduction to Linux with Practice (UC26CA1104, 4 Cr — Ms. Kavya R Sarathi), Programming in C (UC26CA1105, 3 Cr — Ms. Sushmitha M), Mathematical Foundation (UC26CA1106, 3 Cr — Mrs. Chetana Amboji), and Introduction to AI (UG26AI1101, 3 Cr — Basavaraj G V).',
        'Courses',
        'School of Computer Applications (Block B, Room 204)',
        now,
      ],
      [
        'What is the syllabus and credit weightage for UG26AI1101 Introduction to AI?',
        'UG26AI1101 (taught by Basavaraj G V) carries 3 credits (L:2, T:1, P:0) with 50 Internal + 100 Semester End marks. It covers Intelligent Agents, Search & Heuristics, Knowledge Representation, Machine Learning basics, NLP, and Responsible AI.',
        'Courses',
        'School of Computer Applications · AI & Data Science',
        now,
      ],
      [
        'What is the minimum attendance requirement for semester exams at GM University?',
        'Students must maintain at least 75% attendance in each registered subject to be eligible for Semester End Examinations. Condonation up to 65% requires verified medical documentation approved by the Dean.',
        'Exams',
        'Office of Controller of Examinations (examcell@gmu.edu.in)',
        now,
      ],
      [
        'How do I pay my semester tuition and exam fees online?',
        'Log in to the GM University Student Portal, navigate to Finance -> Fee Challan, and pay via UPI, NetBanking, or Debit Card. Offline DD payments are accepted at the Accounts Counter in Admin Block Ground Floor (9:30 AM to 4:00 PM).',
        'Fees',
        'Accounts & Finance Office (+91-8192-233400)',
        now,
      ],
      [
        'What are the Central Library timings and borrowing limits?',
        'The GMU Central Library is open Monday to Saturday from 8:00 AM to 8:30 PM (extended to 10:00 PM during exam weeks). BCA Data Science students can borrow up to 4 books for 15 days using their Student ID card.',
        'Library',
        'Chief Librarian, Knowledge Resource Centre',
        now,
      ],
      [
        'How can I get hostel Wi-Fi credentials or report slow Wi-Fi?',
        'Hostel and campus Wi-Fi uses your USN (e.g. 1GM25DS001) as the username on the GMU-Campus-5G SSID. To reset your password or report weak signal in Hostel Blocks, raise a ticket at the IT Helpdesk or email ithelpdesk@gmu.edu.in.',
        'Campus Facilities',
        'IT Infrastructure Cell (Block A, Room 105)',
        now,
      ],
      [
        'What are the hostel curfews, mess timings, and room allotment rules?',
        'Breakfast is served 7:30-9:00 AM, Lunch 12:30-2:00 PM, Snacks 4:30-5:30 PM, and Dinner 7:30-9:00 PM. Hostel entry gate closes at 9:30 PM; outpass requests require prior digital approval from the Warden.',
        'Hostel',
        'Chief Warden Office (hostel@gmu.edu.in)',
        now,
      ],
      [
        'Where can I check my BCA Data Science Semester 1 timetable and lab rooms?',
        'Timetables for School of Computer Applications (BCA Data Science) are published on the Academic Notice Board and inside the Resource & Timetable portal. Theory sessions run 9:00 AM - 1:00 PM and Linux / C Programming / Mathematical Foundation practicals run 2:00 PM - 5:00 PM.',
        'Timetable',
        'Academic Coordinator, School of Computer Applications',
        now,
      ],
      [
        'How are Internal Assessment (IA) marks calculated?',
        'Two Internal Assessments (IA-1 and IA-2) are conducted per semester for 30 marks each, scaled and combined with 20 marks for continuous lab/quiz evaluation to form the 50-mark Internal score.',
        'Exams',
        'Examination Cell, Admin Block',
        now,
      ],
      [
        'What scholarships are available for Karnataka students at GM University?',
        'GM University supports SSP Post-Matric Scholarships, Vidyasiri, NSP Merit-cum-Means, and GMU Chancellor Merit Scholarships for high-scoring students. Submit income and caste/merit certificates before November 30.',
        'Fees',
        'Scholarship & Student Welfare Desk',
        now,
      ],
      [
        'What is the admission eligibility for BCA Data Science?',
        'Candidates must pass 10+2 / PUC (or equivalent) from a recognized board with minimum 45% aggregate (40% for reserved Karnataka categories) and qualify through GM University admissions screening.',
        'Admission',
        'Admissions Office, GM University Davangere',
        now,
      ],
      [
        'How do I apply for a Bonafide Certificate or Academic Transcript?',
        'Submit an application via the Student Services desk in the Admin Block with your ID card. Bonafide certificates are issued within 2 working days.',
        'Administration',
        'Registrar Office (registrar@gmu.edu.in)',
        now,
      ],
      [
        'What bus routes operate for Davangere and Harihar day scholars?',
        'GM University operates 18 campus buses covering Davangere City, Vidyanagar, MCC B-Block, Shamnur, PB Road, and Harihar. Morning pickup starts at 7:45 AM and return buses depart at 4:45 PM.',
        'Campus Facilities',
        'Transport Coordinator, Gate 1',
        now,
      ],
      [
        'Where are the Linux Practice, C Programming, and AI Laboratories located?',
        'The Data Science & AI Lab (48 workstations) and Linux & C Programming Labs are located on the 2nd Floor of Visvesvaraya Block (Block B).',
        'Campus Facilities',
        'Lab Superintendent, Block B',
        now,
      ],
      [
        'What are the canteen hours and digital payment options?',
        'The Main Campus Canteen operates from 7:45 AM to 6:30 PM Monday through Saturday and accepts UPI, QR payments, and cash.',
        'Campus Facilities',
        'Campus Hospitality Committee',
        now,
      ],
      [
        'How can students book seminar halls or project rooms for club activities?',
        'Use the Resource Management module in Smart Campus to pick an available slot and submit a request. Faculty advisor and Admin approval is confirmed within 24 hours.',
        'Administration',
        'Campus Facilities Manager',
        now,
      ],
      [
        'What is the procedure for re-evaluation or photocopy of answer scripts?',
        'Students may apply within 7 days of result declaration through the Exam Cell portal by paying the nominal script-viewing fee.',
        'Exams',
        'Controller of Examinations',
        now,
      ],
      [
        'Are there mentorship and counselling services for first-semester BCA students?',
        'Every 20 BCA Data Science students are assigned a Faculty Mentor. Confidential academic and personal counselling is available at the Student Wellness Centre (Block C, Room 102).',
        'Administration',
        'Student Wellness & Mentoring Cell',
        now,
      ],
      [
        'How do I register for coding contests, Linux workshops, and campus clubs?',
        'Browse upcoming events in the Event Management module and click Register. Capacity is updated live and confirmation is instant.',
        'Campus Facilities',
        'Student Council & Cultural Desk',
        now,
      ],
      [
        'What coding platforms and licenses are free for BCA Data Science students?',
        'Students receive institutional access to Google Workspace, GitHub Education, JetBrains Academic Pack, Linux Ubuntu Lab VM images, GCC C Compiler toolchains, and Kaggle/Colab resources.',
        'Courses',
        'School of Computer Applications',
        now,
      ],
      [
        'What is the dress code and ID card policy on campus?',
        'Students must wear their GM University ID lanyard visibly inside campus buildings and follow smart casual dress code inside computer laboratories and seminar halls.',
        'Administration',
        'Chief Proctor Office',
        now,
      ],
      [
        'When are Semester 1 End Examinations scheduled?',
        'Odd semester (Sem 1) theory examinations typically begin in the third week of January following practical lab evaluations for Linux (UC26CA1104), C Programming (UC26CA1105), and Mathematical Foundation (UC26CA1106) in early January.',
        'Exams',
        'Examination Cell',
        now,
      ],
      [
        'Who should I contact for data science internships or career guidance?',
        'The Training & Placement Cell (Block A, 3rd Floor) conducts aptitude, C/Python coding, SQL, and resume workshops starting from Semester 2, supplemented by the AI Career Guidance tool.',
        'Administration',
        'Training & Placement Officer (tpo@gmu.edu.in)',
        now,
      ],
    ];
    for (const [q, a, cat, contact, ts] of faqsSeed) {
      insertFaq.run(q, a, cat, contact, ts);
    }

    // 7. 42 Feedback entries tailored to BCA Data Science Sem 1
    const insertFeedback = db.prepare(`
      INSERT INTO feedback (user_id, category, rating, comment, is_anonymous, sentiment, sentiment_score, keywords_json, issue_topic, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const feedbackSamples: Array<[number, string, number, string, number, string]> = [
      [studentRows[0].id, 'Courses', 5, 'UG26AI1101 Introduction to AI lectures by Basavaraj G V are super clear and practical.', 0, '2026-11-01'],
      [studentRows[2].id, 'Wi-Fi', 1, 'Campus Wi-Fi disconnects every 15 minutes in Hostel Block B and speed is terrible during evening study hours.', 1, '2026-11-02'],
      [studentRows[4].id, 'Wi-Fi', 2, 'Wi-Fi signal is very weak near the Library ground floor and frequently drops connections.', 1, '2026-11-03'],
      [studentRows[1].id, 'Faculty', 5, 'Ms. Kavya R Sarathi explains Linux shell commands and file permissions clearly during UC26CA1104 lab practice.', 0, '2026-11-04'],
      [studentRows[3].id, 'Canteen', 2, 'Canteen lunch queue is extremely crowded at 1 PM and prices for snacks feel expensive.', 0, '2026-11-05'],
      [studentRows[5].id, 'Library', 5, 'Quiet study rooms and new Data Science and C programming reference books in the Central Library are excellent.', 0, '2026-11-06'],
      [studentRows[6].id, 'Labs', 2, 'Two workstations in Linux Practice Lab crashed repeatedly and several keyboards are faulty.', 0, '2026-11-07'],
      [studentRows[7].id, 'Courses', 5, 'Loved the hands-on UC26CA1105 Programming in C lab sessions with Ms. Sushmitha M.', 0, '2026-11-08'],
      [studentRows[8].id, 'Timetable', 2, 'There is a timetable clash between Mathematical Foundation practical batch B and club hour on Wednesdays.', 1, '2026-11-09'],
      [studentRows[9].id, 'Hostel', 3, 'Hostel rooms are clean and spacious, though hot water timing in the morning is too short.', 0, '2026-11-10'],
      [studentRows[10].id, 'Wi-Fi', 1, 'Hostel Wi-Fi bandwidth is very slow and buffering makes online data science lectures frustrating.', 1, '2026-11-11'],
      [studentRows[11].id, 'Faculty', 4, 'Mrs. Chetana Amboji is very supportive during Mathematical Foundation doubt-clearing hours before IA-2.', 0, '2026-11-12'],
      [studentRows[12].id, 'Labs', 2, 'Two terminal systems in C Programming Lab have outdated GCC configurations on bench 4.', 1, '2026-11-13'],
      [studentRows[13].id, 'Canteen', 3, 'South Indian breakfast is good, but hygiene around the juice counter needs improvement.', 0, '2026-11-14'],
      [studentRows[14].id, 'Wi-Fi', 2, 'Wi-Fi login portal hangs on mobile devices near Block B.', 1, '2026-11-15'],
      [studentRows[15].id, 'Library', 4, 'Extended library hours until 10 PM during IA exams are really helpful.', 0, '2026-11-16'],
      [studentRows[16].id, 'Courses', 4, 'Good balance between theory notes and Programming in C lab assignments.', 0, '2026-11-17'],
      [studentRows[17].id, 'Faculty', 5, 'Dr. Shivanna G B and Dr. Roopa M V make Ksheera Kannada / Katha Sourabha classes very engaging.', 0, '2026-11-18'],
      [studentRows[18].id, 'Labs', 2, 'Lab PCs take 10 minutes to boot into Linux and some lack updated compiler packages.', 0, '2026-11-19'],
      [studentRows[19].id, 'Canteen', 2, 'Waiting time in the canteen between 1:00 and 1:30 PM is too long; we rush to afternoon labs.', 1, '2026-11-20'],
      [studentRows[20].id, 'Hostel', 4, 'Evening snacks and warden support in Girls Hostel are good.', 0, '2026-11-21'],
      [studentRows[21].id, 'Courses', 5, 'Interactive quizzes in class make Introduction to AI engaging and easy to remember.', 0, '2026-11-22'],
      [studentRows[22].id, 'Wi-Fi', 2, 'Wi-Fi disconnects during GitHub pushes in the 2nd floor seminar hall.', 1, '2026-11-23'],
      [studentRows[23].id, 'Library', 5, 'Clean seating and fast book checkout system with student ID.', 0, '2026-11-24'],
      [studentRows[24].id, 'Courses', 2, 'Mathematical Foundation pace feels rushed and I am struggling with matrix and probability exercises.', 0, '2026-11-25'],
      [studentRows[25].id, 'Canteen', 4, 'Dosa and coffee quality improved this month, appreciated the quick UPI counter.', 0, '2026-11-26'],
      [studentRows[26].id, 'Labs', 4, 'New dual-boot Linux machines in Block B run smoothly for UC26CA1104 practice.', 0, '2026-11-27'],
      [studentRows[27].id, 'Faculty', 5, 'Mrs. Nazima Begum Boudiwale gives very encouraging feedback in English Insight presentations.', 0, '2026-11-28'],
      [studentRows[28].id, 'Hostel', 2, 'Corridor fans and washroom cleaning on 3rd floor need quicker maintenance.', 1, '2026-11-29'],
      [studentRows[29].id, 'Courses', 4, 'English Insight (UL26FHE12) presentations boosted confidence for technical viva.', 0, '2026-11-30'],
      [studentRows[2].id, 'Courses', 2, 'Need extra remedial sessions for C pointers and arrays before finals.', 0, '2026-12-01'],
      [studentRows[4].id, 'Labs', 2, 'Lab projector in room 204 is dim and hard to read from the back row.', 1, '2026-12-02'],
      [studentRows[0].id, 'Library', 5, 'Awesome collection of Data Science, Linux, and C programming textbooks.', 0, '2026-12-03'],
      [studentRows[1].id, 'Wi-Fi', 2, 'Unstable Wi-Fi speed in Hostel Block A after 8 PM.', 1, '2026-12-04'],
      [studentRows[3].id, 'Faculty', 5, 'Great guidance from BCA Data Science faculty for our first-semester mini project.', 0, '2026-12-05'],
      [studentRows[5].id, 'Canteen', 3, 'Food is decent, just need one more billing counter during lunch rush.', 0, '2026-12-05'],
      [studentRows[6].id, 'Wi-Fi', 1, 'Frequent Wi-Fi network drops interrupt online quiz submissions.', 1, '2026-12-06'],
      [studentRows[7].id, 'Hostel', 4, 'Mess dinner menu is clean and hygienic overall.', 0, '2026-12-06'],
      [studentRows[12].id, 'Faculty', 2, 'Timetable slot for extra tutorial clashes with bus departure at 4:45 PM.', 0, '2026-12-07'],
      [studentRows[13].id, 'Courses', 5, 'Modern BCA Data Science syllabus with Linux, C, Math Foundations, and AI.', 0, '2026-12-07'],
      [studentRows[14].id, 'Labs', 3, 'Lab equipment works well overall; more Linux practice terminals before practicals would help.', 0, '2026-12-08'],
      [studentRows[15].id, 'Wi-Fi', 2, 'Slow campus Wi-Fi upload speed when submitting large dataset files.', 1, '2026-12-08'],
    ];

    for (const [uid, cat, rating, comment, anon, dateStr] of feedbackSamples) {
      const analysis = analyzeSentiment(comment, cat);
      insertFeedback.run(
        uid, cat, rating, comment, anon,
        analysis.sentiment, analysis.score, JSON.stringify(analysis.keywords), analysis.issueTopic,
        `${dateStr}T10:30:00Z`
      );
    }

    // 8. 22 Careers Seed Dataset (Data Science & Computing focus)
    const insertCareer = db.prepare(`
      INSERT INTO careers (title, domain, description, required_skills_json, avg_salary_inr, roadmap_summary, resources_json)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const careersSeed: Array<[string, string, string, string[], string, string, string[]]> = [
      ['Data Scientist', 'Data & Analytics', 'Extract insights from structured and unstructured datasets using statistics, ML, and visualization.', ['Python', 'Statistics', 'SQL', 'Pandas', 'Data Visualization', 'Machine Learning', 'Mathematics'], '7 - 16 LPA', 'Math & Statistics -> SQL & Python EDA -> Predictive Modeling -> Storytelling', ['Kaggle Micro-courses', 'StatQuest', 'Mode SQL Tutorial']],
      ['Machine Learning Engineer', 'Artificial Intelligence', 'Design, train, and deploy predictive ML models and recommendation systems in production.', ['Python', 'Machine Learning', 'Scikit-Learn', 'Mathematics', 'SQL', 'Linux', 'Git'], '8 - 18 LPA', 'Python & Math -> Classical ML -> Deep Learning -> MLOps Deployment', ['Scikit-Learn Docs', 'Fast.ai Practical Deep Learning', 'Kaggle Learn']],
      ['Data Analyst', 'Data & Analytics', 'Transform operational metrics into executive dashboards and actionable KPI reports.', ['SQL', 'Excel', 'Tableau', 'Python', 'Data Visualization', 'Statistics'], '4.5 - 10 LPA', 'Excel & SQL -> Data Cleaning -> BI Dashboards -> Business Storytelling', ['SQLBolt', 'Tableau Public Gallery', 'Google Data Analytics']],
      ['NLP & Conversational AI Engineer', 'Artificial Intelligence', 'Create chatbots, semantic search engines, and multilingual language tools including Kannada & English.', ['Python', 'NLP', 'Machine Learning', 'PyTorch', 'REST APIs', 'Algorithms'], '9 - 19 LPA', 'Text Preprocessing & TF-IDF -> Transformers -> RAG & Evaluation', ['Hugging Face Course', 'Stanford CS224N', 'spaCy 101']],
      ['Linux Systems & Cloud Engineer', 'Cloud & DevOps', 'Manage Linux servers, shell automation, Docker containers, and reliable cloud data pipelines.', ['Linux', 'Bash', 'Docker', 'AWS', 'Git', 'Python', 'Networking'], '7 - 16 LPA', 'Linux & Shell Scripting -> Docker -> Kubernetes -> Cloud Data Ops', ['Linux Journey', 'Docker Docs', 'AWS Skill Builder']],
      ['Full-Stack Web Developer', 'Software Engineering', 'Build responsive client interfaces and scalable backend APIs with modern databases.', ['JavaScript', 'TypeScript', 'React', 'Node.js', 'HTML/CSS', 'SQL', 'Git'], '6 - 14 LPA', 'HTML/CSS/JS -> React + TypeScript -> Node/Express APIs -> PostgreSQL/SQLite', ['MDN Web Docs', 'Full Stack Open', 'React Official Docs']],
      ['Cybersecurity Analyst', 'Cybersecurity', 'Protect campus and enterprise Linux networks, monitor threats, and conduct vulnerability assessments.', ['Linux', 'Networking', 'Python', 'Security Auditing', 'Git'], '6 - 13 LPA', 'Networking Fundamentals -> Linux & Bash -> Web/AppSec -> SOC & SIEM', ['TryHackMe', 'OWASP Top 10', 'Cisco NetAcad']],
      ['Database Administrator', 'Data & Analytics', 'Ensure database availability, SQL query tuning, backups, and strict security compliance.', ['SQL', 'Linux', 'Networking', 'Python'], '5.5 - 12 LPA', 'Relational Modeling -> Query Optimization -> Backup & Replication -> Security', ['Use The Index Luke', 'SQLite & Postgres Docs']],
      ['Systems & C Programmer', 'Software Engineering', 'Build high-performance system utilities, data engines, and embedded software in C and Linux.', ['C Programming', 'Linux', 'Algorithms', 'Git'], '6 - 14 LPA', 'C Pointers & Memory -> Linux Syscalls -> Data Structures -> Systems Design', ['Beej Guide to C', 'Linux Man Pages']],
      ['AI Ethics & Governance Specialist', 'Artificial Intelligence', 'Audit ML models for bias, privacy compliance, explainability, and safe deployment.', ['Machine Learning', 'Statistics', 'Communication', 'Research', 'Python'], '7 - 15 LPA', 'AI Fundamentals -> Fairness Metrics -> Privacy Engineering -> Policy Frameworks', ['NIST AI RMF', 'Google Responsible AI Practices', 'Fairlearn Docs']],
      ['UI/UX Product Designer', 'Product & Design', 'Research user workflows, craft wireframes, and design accessible analytics interfaces.', ['Figma', 'User Research', 'UI Design', 'HTML/CSS', 'Communication'], '5 - 12 LPA', 'Design Principles -> Figma Prototyping -> Usability Testing -> Design Systems', ['Figma Learn', 'Laws of UX', 'Google UX Certificate']],
      ['Backend Software Engineer', 'Software Engineering', 'Architect high-throughput APIs, authentication systems, and database schemas.', ['Python', 'SQL', 'REST APIs', 'Algorithms', 'Linux', 'Git'], '6 - 15 LPA', 'Data Structures -> APIs & Auth -> Database Indexing -> Distributed Caching', ['System Design Primer', 'NeetCode', 'PostgreSQL Tutorial']],
      ['Mobile App Developer', 'Mobile Engineering', 'Build cross-platform Android and iOS applications for consumer and campus services.', ['Flutter', 'Dart', 'Firebase', 'REST APIs', 'Git', 'UI Design'], '5 - 13 LPA', 'Dart/Kotlin -> State Management -> Local Storage & APIs -> Play Store Release', ['Flutter Docs', 'Android Basics Compose', 'Firebase Guides']],
      ['Embedded & IoT Data Engineer', 'IoT & Hardware', 'Integrate microcontrollers, C telemetry firmware, and edge analytics pipelines.', ['C Programming', 'Linux', 'Python', 'Networking'], '5 - 12 LPA', 'C & Linux -> ESP32/ARM -> MQTT & Telemetry -> Edge Analytics', ['Random Nerd Tutorials', 'Embedded Artistry']],
      ['Computer Vision Engineer', 'Artificial Intelligence', 'Develop image recognition, OCR, and inspection pipelines for healthcare and smart cities.', ['Python', 'PyTorch', 'Machine Learning', 'Mathematics', 'Git'], '8 - 17 LPA', 'OpenCV Basics -> CNNs -> Object Detection -> Edge Optimization', ['PyImageSearch', 'PyTorch Vision Tutorials', 'CS231n']],
      ['Business Intelligence Analyst', 'Business & Management', 'Bridge analytics teams and stakeholders with SQL metrics, dashboards, and ROI insights.', ['Excel', 'SQL', 'Communication', 'Data Visualization', 'Statistics'], '5 - 11 LPA', 'Requirement Gathering -> SQL & Metrics -> BI Dashboards -> Stakeholder Decks', ['IIBA BABOK Guide', 'SQLZoo']],
      ['QA Automation Engineer', 'Software Engineering', 'Build automated end-to-end test suites to guarantee software reliability before release.', ['JavaScript', 'Python', 'Linux', 'Git', 'REST APIs'], '4.5 - 10 LPA', 'Testing Fundamentals -> Playwright/Selenium -> API Testing -> CI Integration', ['Playwright Docs', 'Ministry of Testing']],
      ['AI Research Scientist', 'Artificial Intelligence', 'Publish novel algorithms, benchmark architectures, and push state-of-the-art AI capabilities.', ['Python', 'Mathematics', 'PyTorch', 'Research', 'Machine Learning', 'NLP'], '10 - 24 LPA', 'Math Foundations & Prob -> Paper Implementations -> Experimentation -> Publishing', ['arXiv cs.LG', 'Papers With Code', 'MIT Deep Learning']],
      ['Site Reliability Engineer', 'Cloud & DevOps', 'Maintain uptime, Linux observability, and automated incident recovery for large data platforms.', ['Linux', 'Python', 'Docker', 'AWS', 'Networking'], '8 - 18 LPA', 'Linux Internals -> Monitoring & SLOs -> Incident Automation -> Chaos Testing', ['Google SRE Book', 'Prometheus Docs']],
      ['Product Manager (Data & Tech)', 'Business & Management', 'Define product vision, analyze user funnels, and guide cross-functional engineering launches.', ['Communication', 'User Research', 'Data Visualization', 'SQL', 'Figma'], '8 - 18 LPA', 'User Discovery -> Metrics & Funnels -> PRDs & Roadmaps -> GTM Strategy', ['Inspired by Marty Cagan', 'Lenny Newsletter']],
      ['EdTech Instructional Technologist', 'Product & Design', 'Combine pedagogy with AI tutoring tools to create effective digital learning modules.', ['Communication', 'HTML/CSS', 'Python', 'User Research', 'Research'], '4.5 - 9 LPA', 'Learning Science -> Interactive Content -> LMS Analytics -> AI Tutor Design', ['Coursera Pedagogy', 'H5P Docs']],
      ['Technical Educator / Lecturer', 'Artificial Intelligence', 'Teach computer applications & data science foundations, mentor undergraduate projects, and lead campus labs.', ['Python', 'C Programming', 'Communication', 'Research', 'Machine Learning'], '5 - 12 LPA', 'Subject Mastery -> Lab Curriculum -> Student Mentoring -> Academic Publishing', ['NPTEL Faculty Dev', 'CS Teaching Tips']],
    ];
    for (const [title, domain, desc, skills, sal, road, res] of careersSeed) {
      insertCareer.run(title, domain, desc, JSON.stringify(skills), sal, road, JSON.stringify(res));
    }

    // 9. 12 Campus Resources + Bookings
    const insertRes = db.prepare(`
      INSERT INTO resources (name, resource_type, capacity, location, status, facilities_json, maintenance_notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const resourcesSeed: Array<[string, string, number, string, string, string[], string]> = [
      ['Sir M. Visvesvaraya Seminar Hall', 'Seminar Hall', 220, 'Admin Block, 1st Floor', 'available', ['Projector', 'Audio System', 'AC', 'Live Streaming', 'Podium'], 'Audio mixer serviced Nov 2026'],
      ['AI & Data Science Lab 1', 'Lab', 60, 'Block B, 2nd Floor', 'available', ['GPU Workstations', 'Projector', 'Wi-Fi 6', 'Whiteboard'], 'All 60 Linux/Python workstations verified'],
      ['C Programming & Algorithms Lab 2', 'Lab', 60, 'Block B, 2nd Floor', 'available', ['Desktop PCs', 'GCC Toolchain', 'Projector', 'Whiteboard'], '2 keyboards scheduled for replacement'],
      ['Classroom LH-101 (BCA Block)', 'Classroom', 75, 'Block A, 1st Floor', 'available', ['Smart Board', 'Projector', 'Audio System'], 'Routine inspection passed'],
      ['Classroom LH-102 (BCA Block)', 'Classroom', 75, 'Block A, 1st Floor', 'available', ['Projector', 'Whiteboard'], 'Normal operation'],
      ['Linux & Open Source Lab', 'Lab', 50, 'Block B, 3rd Floor', 'available', ['Ubuntu Dual-Boot PCs', 'SSH Terminal Server', 'Projector'], 'Ubuntu 24.04 lab images updated'],
      ['Mini Auditorium (Kuvempu Hall)', 'Seminar Hall', 120, 'Block C, 2nd Floor', 'available', ['Projector', 'AC', 'Audio System', 'Stage Lighting'], 'Operational'],
      ['Innovation & Data Sprint Studio', 'Lab', 45, 'Block B, 3rd Floor', 'available', ['Wi-Fi 6', 'Flexible Tables', 'Smart Board', 'Power Strips'], 'Open for BCA student sprint teams'],
      ['Board Room (Academic Council)', 'Classroom', 28, 'Admin Block, 2nd Floor', 'available', ['Video Conferencing', 'AC', 'Smart Display'], 'Operational'],
      ['Portable 4K Laser Projector Kit #1', 'Equipment', 1, 'IT Store, Block A', 'available', ['HDMI', 'Wireless Cast', 'Tripod Screen'], 'Lamp hours: 210 / 4000'],
      ['Data Analytics & IoT Sensor Kit Bundle', 'Equipment', 10, 'Block B Lab Store', 'available', ['ESP32', 'Telemetry Sensors', 'Raspberry Pi'], '10 kits ready for issue'],
      ['Seminar Room B-305 (AC Upgrade)', 'Seminar Hall', 90, 'Block B, 3rd Floor', 'maintenance', ['Projector', 'Whiteboard'], 'HVAC compressor maintenance until Dec 18'],
    ];
    const resourceIds: number[] = [];
    for (const [name, rtype, cap, loc, status, fac, notes] of resourcesSeed) {
      const info = insertRes.run(name, rtype, cap, loc, status, JSON.stringify(fac), notes);
      resourceIds.push(Number(info.lastInsertRowid));
    }

    const insertBooking = db.prepare(`
      INSERT INTO resource_bookings (resource_id, user_id, purpose, attendees, booking_date, start_time, end_time, status, reviewed_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertBooking.run(resourceIds[0], facultyIds[0], 'UG26AI1101 Guest Lecture on Responsible AI', 180, '2026-12-12', '10:00', '12:00', 'approved', 1, now);
    insertBooking.run(resourceIds[5], facultyIds[3], 'UC26CA1104 Linux Shell Scripting Practical Mock Test', 48, '2026-12-14', '14:00', '16:30', 'approved', 1, now);
    insertBooking.run(resourceIds[7], studentRows[0].id, 'BCA Data Science Club Weekend Analytics Sprint', 35, '2026-12-15', '15:00', '17:30', 'pending', null, now);
    insertBooking.run(resourceIds[6], facultyIds[2], 'UL26FHE12 English Insight Viva & Presentation Practice', 90, '2026-12-16', '09:30', '11:30', 'approved', 1, now);

    // 10. 6 Events + Registrations featuring the real BCA Data Science faculty
    const insertEvent = db.prepare(`
      INSERT INTO events (
        title, event_type, event_date, event_time, venue, description, capacity,
        organizer_id, organizer_name, ai_announcement, ai_tagline, ai_agenda, ai_reminder, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?)
    `);
    const eventsSeed = [
      ['GMU BCA Data Science & AI Hackathon 2026', 'Hackathon', '2026-12-20', '09:00', 'Innovation & Data Sprint Studio, Block B', '24-hour beginner-friendly Data Science & AI prototype sprint for Semester 1 BCA students.', 80, facultyIds[0], 'Basavaraj G V', 'Join fellow GM University BCA Data Science innovators to build practical AI prototypes addressing campus life!', 'Code. Analyze. Transform GMU.', '09:00 Check-in | 10:00 Problem Statements | 13:00 Mentor Review | 17:00 Demo Pitch', 'Reminder: Bring your college ID card and laptop charger tomorrow at 9:00 AM!'],
      ['Responsible AI & Ethics Colloquium', 'Seminar', '2026-12-14', '11:00', 'Sir M. Visvesvaraya Seminar Hall', 'Interactive faculty-student panel on fairness, privacy, and explainable AI in education.', 200, facultyIds[0], 'Basavaraj G V', 'Explore how transparency and human oversight shape trustworthy campus AI systems.', 'Intelligence Guided by Integrity.', '11:00 Keynote | 11:45 Case Studies | 12:30 Open Q&A', 'Starts at 11 AM in Visvesvaraya Seminar Hall — seats filling fast.'],
      ['Linux Shell & C Programming Bootcamp', 'Workshop', '2026-12-18', '14:00', 'Linux & Open Source Lab, Block B', 'Hands-on revision workshop covering Linux CLI workflows (UC26CA1104) and C pointers/arrays (UC26CA1105).', 50, facultyIds[3], 'Ms. Kavya R Sarathi', 'Strengthen your Linux command-line and C programming skills before IA-2 and Semester Finals.', 'Master the Terminal. Write Clean C.', '14:00 Linux Permissions & Pipes | 15:00 C Pointers Lab | 16:00 Live Quiz', 'Lab systems are pre-configured; bring your lab observation record.'],
      ['Ksheera Kannada & English Communication Showcase', 'Cultural & Tech', '2026-12-22', '15:30', 'Mini Auditorium (Kuvempu Hall)', 'Bilingual student showcase blending Kannada literary insights and English Insight presentations with regional AI tools.', 120, facultyIds[2], 'Mrs. Nazima Begum Boudiwale', 'Celebrating fluent expression across Kannada and English alongside student tech storytelling.', 'Namma Bhashe, Clear Expression.', '15:30 Welcome | 16:00 Kannada & English Talks | 17:00 Open Mic', 'Do not miss the bilingual presentation showcase at Kuvempu Hall!'],
      ['Mathematical Foundation Clinic for Data Science', 'Workshop', '2026-11-20', '10:30', 'Classroom LH-101 (BCA Block)', 'Problem-solving clinic for UC26CA1106 covering matrices, logic, and probability foundations.', 75, facultyIds[5], 'Mrs. Chetana Amboji', 'Build mathematical confidence for data science models and Semester 1 exams.', 'Strong Math. Smarter Models.', '10:30 Matrix Algebra | 11:30 Probability Practice', 'Completed event — worked solutions available in Study Library.'],
      ['Freshers C Programming Challenge', 'Competition', '2026-11-10', '14:00', 'C Programming & Algorithms Lab 2', '60-minute C coding and logic puzzle contest exclusively for Semester 1 BCA Data Science teams.', 60, facultyIds[4], 'Ms. Sushmitha M', 'Test your C programming speed and problem-solving logic!', 'Fast Minds. Clean C Code.', '14:00 Contest Kickoff | 15:15 Leaderboard Awards', 'Completed event.'],
    ];
    const eventIds: number[] = [];
    for (const ev of eventsSeed) {
      const info = insertEvent.run(...ev, now);
      eventIds.push(Number(info.lastInsertRowid));
    }

    const insertReg = db.prepare('INSERT INTO event_registrations (event_id, user_id, registered_at) VALUES (?, ?, ?)');
    [0, 1, 3, 5, 7, 9].forEach((sIdx) => insertReg.run(eventIds[0], studentRows[sIdx].id, now));
    [0, 1, 2, 4, 6, 8].forEach((sIdx) => insertReg.run(eventIds[1], studentRows[sIdx].id, now));
    [0, 2, 3, 6].forEach((sIdx) => insertReg.run(eventIds[2], studentRows[sIdx].id, now));

    // 11. Content Studio Published Announcements & Drafts
    const insertContent = db.prepare(`
      INSERT INTO content_studio (
        author_id, author_name, content_type, subject_or_topic, audience, tone, length,
        title, body, status, reviewed_by, ai_provider, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertContent.run(
      facultyIds[0], 'Basavaraj G V', 'Announcement', 'UG26AI1101 Viva & Project Demo', 'Semester 1 BCA Data Science Students', 'friendly', 'short',
      'UG26AI1101 Smart Campus AI Project Review Schedule',
      'Dear Semester 1 BCA Data Science students, internal project demonstrations for Introduction to AI (UG26AI1101) will be held in AI & Data Science Lab 1 on December 21. Please bring your working demo and Responsible AI documentation.',
      'Published', 1, 'offline', now, now
    );
    insertContent.run(
      1, 'Dr. Swetha', 'Circular', 'Library Extended Hours During Exam Prep', 'School of Computer Applications — All Students & Faculty', 'formal', 'short',
      'Extended Central Library Timings (8:00 AM - 10:00 PM)',
      'To support Semester 1 BCA Data Science examination preparation, the GM University Central Library in Davangere will remain open until 10:00 PM on weekdays starting December 15. Please carry your university ID card for evening entry.',
      'Published', 1, 'offline', now, now
    );
    insertContent.run(
      facultyIds[3], 'Ms. Kavya R Sarathi', 'Assignment', 'UC26CA1104 Linux File Permissions & Shell Scripting', 'Semester 1 BCA Data Science', 'formal', 'medium',
      'Lab Sheet 5: Linux Shell Pipes, grep & File Permissions (UC26CA1104)',
      'Objective: Practice chmod/chown permissions, shell redirection pipelines, and process monitoring commands on Ubuntu Lab terminals. Submit your annotated terminal script output before Friday 5 PM.',
      'Draft', null, 'offline', now, now
    );

    // 12. Initial Responsible AI Audit Logs
    const insertAudit = db.prepare(`
      INSERT INTO ai_audit_logs (user_id, user_role, module, prompt_summary, mode_used, anonymized, blocked_reason, feedback_vote, latency_ms, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertAudit.run(studentRows[0].id, 'student', 'Campus Chatbot', 'Asked about BCA Data Science Semester 1 subjects & 75% attendance rule', 'offline', 1, '', 'up', 14, now);
    insertAudit.run(facultyIds[0], 'faculty', 'Attendance Shortage Draft', 'Drafted polite attendance counselling note for [Student_A]', 'offline', 1, '', 'up', 22, now);
    insertAudit.run(1, 'admin', 'Feedback Executive Summary', 'Generated executive action plan from 42 anonymized BCA student feedback entries', 'offline', 1, '', null, 19, now);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
