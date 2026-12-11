export type UserRole = 'student' | 'faculty' | 'admin';

export type ModuleId =
  | 'dashboard'
  | 'chatbot'
  | 'academic'
  | 'performance'
  | 'attendance'
  | 'feedback'
  | 'events'
  | 'career'
  | 'resources'
  | 'content'
  | 'responsible-ai';

export interface CampusUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  usnOrEmpId: string;
  department: string;
  semester?: number;
  cgpa?: number;
  skills?: string[];
  interests?: string;
  preferredDomain?: string;
}

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface RiskFactor {
  factor: string;
  impact: number;
  detail: string;
}

export interface StudentAnalyticsRow {
  id: number;
  name: string;
  email: string;
  usn_or_emp_id: string;
  department: string;
  semester: number;
  cgpa: number;
  avgMarksPct: number;
  failedSubjects: number;
  attendedClasses: number;
  totalClasses: number;
  attendancePct: number;
  attendanceStatus: 'healthy' | 'warning' | 'shortage';
  classesNeeded: number;
  negativeFeedbackCount: number;
  classRank: number;
  risk: {
    riskScore: number;
    riskLevel: 'Low' | 'Medium' | 'High';
    probability: number;
    factors: RiskFactor[];
  };
}
