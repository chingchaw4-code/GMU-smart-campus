import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

let dbInstance: DatabaseSync | null = null;

/**
 * Initialize and return the singleton SQLite database connection.
 * Creates all 16 Smart Campus tables if they do not exist.
 */
export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const dbPath = path.join(dataDir, 'smart_campus.db');
  const db = new DatabaseSync(dbPath);

  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student', 'faculty', 'admin')),
      usn_or_emp_id TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      semester INTEGER DEFAULT 1,
      cgpa REAL DEFAULT 7.5,
      skills_json TEXT DEFAULT '[]',
      interests TEXT DEFAULT '',
      preferred_domain TEXT DEFAULT 'Artificial Intelligence',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      short_code TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      semester INTEGER NOT NULL,
      credits INTEGER NOT NULL DEFAULT 3,
      lecture_hours INTEGER NOT NULL DEFAULT 2,
      tutorial_hours INTEGER NOT NULL DEFAULT 0,
      practical_hours INTEGER NOT NULL DEFAULT 0,
      faculty_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      department TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      assessment_name TEXT NOT NULL,
      internal_marks REAL NOT NULL DEFAULT 0,
      internal_max REAL NOT NULL DEFAULT 50,
      exam_marks REAL NOT NULL DEFAULT 0,
      exam_max REAL NOT NULL DEFAULT 100,
      semester INTEGER NOT NULL DEFAULT 1,
      recorded_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('present', 'absent')),
      marked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      UNIQUE(student_id, subject_id, date)
    );

    CREATE TABLE IF NOT EXISTS campus_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS faq_knowledge_base (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      category TEXT NOT NULL,
      office_contact TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      source_faq_id INTEGER,
      source_label TEXT DEFAULT '',
      is_ai_generated INTEGER NOT NULL DEFAULT 0,
      feedback_vote TEXT CHECK(feedback_vote IN ('up', 'down') OR feedback_vote IS NULL),
      audit_log_id INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS study_library (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      subject TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      length TEXT NOT NULL,
      notes_md TEXT NOT NULL,
      summary_md TEXT NOT NULL,
      quiz_json TEXT NOT NULL,
      practice_json TEXT NOT NULL,
      flashcards_json TEXT NOT NULL,
      ai_provider TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
      comment TEXT NOT NULL,
      is_anonymous INTEGER NOT NULL DEFAULT 0,
      sentiment TEXT NOT NULL CHECK(sentiment IN ('positive', 'neutral', 'negative')),
      sentiment_score REAL NOT NULL DEFAULT 0,
      keywords_json TEXT NOT NULL DEFAULT '[]',
      issue_topic TEXT NOT NULL DEFAULT 'General Campus',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      event_type TEXT NOT NULL,
      event_date TEXT NOT NULL,
      event_time TEXT NOT NULL,
      venue TEXT NOT NULL,
      description TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 100,
      organizer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      organizer_name TEXT NOT NULL,
      ai_announcement TEXT DEFAULT '',
      ai_tagline TEXT DEFAULT '',
      ai_agenda TEXT DEFAULT '',
      ai_reminder TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'published',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS event_registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      registered_at TEXT NOT NULL,
      UNIQUE(event_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS careers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL UNIQUE,
      domain TEXT NOT NULL,
      description TEXT NOT NULL,
      required_skills_json TEXT NOT NULL,
      avg_salary_inr TEXT NOT NULL,
      roadmap_summary TEXT NOT NULL,
      resources_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      resource_type TEXT NOT NULL,
      capacity INTEGER NOT NULL,
      location TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('available', 'maintenance')),
      facilities_json TEXT NOT NULL DEFAULT '[]',
      maintenance_notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS resource_bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      resource_id INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL,
      attendees INTEGER NOT NULL DEFAULT 1,
      booking_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected')),
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS content_studio (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_name TEXT NOT NULL,
      content_type TEXT NOT NULL,
      subject_or_topic TEXT NOT NULL,
      audience TEXT NOT NULL,
      tone TEXT NOT NULL,
      length TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('Draft', 'Approved', 'Published')),
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      ai_provider TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_role TEXT NOT NULL,
      module TEXT NOT NULL,
      prompt_summary TEXT NOT NULL,
      mode_used TEXT NOT NULL,
      anonymized INTEGER NOT NULL DEFAULT 1,
      blocked_reason TEXT DEFAULT '',
      feedback_vote TEXT CHECK(feedback_vote IN ('up', 'down') OR feedback_vote IS NULL),
      latency_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  const subjectCols = (db.prepare(`PRAGMA table_info(subjects)`).all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!subjectCols.includes('short_code')) {
    db.exec(`ALTER TABLE subjects ADD COLUMN short_code TEXT NOT NULL DEFAULT '';`);
  }
  if (!subjectCols.includes('lecture_hours')) {
    db.exec(`ALTER TABLE subjects ADD COLUMN lecture_hours INTEGER NOT NULL DEFAULT 2;`);
  }
  if (!subjectCols.includes('tutorial_hours')) {
    db.exec(`ALTER TABLE subjects ADD COLUMN tutorial_hours INTEGER NOT NULL DEFAULT 0;`);
  }
  if (!subjectCols.includes('practical_hours')) {
    db.exec(`ALTER TABLE subjects ADD COLUMN practical_hours INTEGER NOT NULL DEFAULT 0;`);
  }

  dbInstance = db;
  return db;
}
