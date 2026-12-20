import { getApiBaseUrl } from '../config';
import { apiRequest, apiUpload } from './client';
import {
  AssessmentResponse,
  AssessmentStatus,
  AssignableLeadershipRole,
  AtRiskAbsenteeResponse,
  AttendanceRecordResponse,
  AttendanceTodayResponse,
  BulkAttendanceRequest,
  BulkAttendanceResponse,
  BulkMarksRequest,
  BulkMarksResponse,
  CapturePaymentRequest,
  ChatResponse,
  CreateHeadStaffRequest,
  CreateHeadStudentRequest,
  DailySummaryResponse,
  DepositSlipOcrResponse,
  DeputyDashboardResponse,
  DirectoryResponse,
  DraftReportCommentResponse,
  EnrolmentFormOcrResponse,
  EnrollmentResponse,
  HeadDashboardResponse,
  HeadDocumentResponse,
  HeadFolderResponse,
  LoginRequest,
  LoginResponse,
  MarkSheetOcrResponse,
  MarksProgressResponse,
  PaymentResponse,
  PaymentStatus,
  RejectPaymentRequest,
  SchoolClassResponse,
  StaffDirectoryItem,
  StaffMemberResponse,
  StudentDirectoryItem,
  StudentMarkResponse,
  StudentStatementResponse,
  SubjectResponse,
  TermReportCardResponse,
  TermReportCommentResponse,
  TermResponse,
  UpdateStaffStatusRequest,
  UpdateStudentStatusRequest,
  UpdateTermReportCommentRequest,
  UploadFileAsset,
  UserProfileResponse,
  VerifyPaymentResponse,
} from './types';

function unwrap<T>(data: T | undefined, fallbackMessage: string): T {
  if (data === undefined) {
    throw new Error(fallbackMessage);
  }
  return data;
}

// ------------------------------------------------------------------ Auth

export const authApi = {
  async login(request: LoginRequest): Promise<LoginResponse> {
    const res = await apiRequest<LoginResponse>('/auth/login', {
      method: 'POST',
      body: request,
      skipAuth: true,
    });
    return unwrap(res.data, 'Invalid login response from server');
  },

  async me(): Promise<UserProfileResponse> {
    const res = await apiRequest<UserProfileResponse>('/auth/me');
    return unwrap(res.data, 'Unable to load user profile');
  },
};

// ------------------------------------------------------------------ Academics

export const academicsApi = {
  async getTerms(academicYearId?: number): Promise<TermResponse[]> {
    const res = await apiRequest<TermResponse[]>('/academics/terms', {
      query: { academicYearId },
    });
    return res.data ?? [];
  },

  async getClasses(activeOnly = true): Promise<SchoolClassResponse[]> {
    const res = await apiRequest<SchoolClassResponse[]>('/academics/classes', {
      query: { activeOnly },
    });
    return res.data ?? [];
  },

  async getSubjects(activeOnly = true): Promise<SubjectResponse[]> {
    const res = await apiRequest<SubjectResponse[]>('/academics/subjects', {
      query: { activeOnly },
    });
    return res.data ?? [];
  },

  async getEnrollments(termId?: number, classId?: number): Promise<EnrollmentResponse[]> {
    const res = await apiRequest<EnrollmentResponse[]>('/enrollments', {
      query: { termId, classId },
    });
    return res.data ?? [];
  },
};

// ------------------------------------------------------------------ Finance

export const financeApi = {
  async getDailySummary(date?: string): Promise<DailySummaryResponse> {
    const res = await apiRequest<DailySummaryResponse>('/finance/reports/daily-summary', {
      query: { date },
    });
    return unwrap(res.data, 'Daily summary unavailable');
  },

  async listPayments(status?: PaymentStatus, enrollmentId?: number): Promise<PaymentResponse[]> {
    const res = await apiRequest<PaymentResponse[]>('/finance/payments', {
      query: { status, enrollmentId },
    });
    return res.data ?? [];
  },

  async capturePayment(request: CapturePaymentRequest): Promise<PaymentResponse> {
    const res = await apiRequest<PaymentResponse>('/finance/payments', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Payment capture failed');
  },

  async verifyPayment(paymentId: number): Promise<VerifyPaymentResponse> {
    const res = await apiRequest<VerifyPaymentResponse>(`/finance/payments/${paymentId}/verify`, {
      method: 'PATCH',
    });
    return unwrap(res.data, 'Payment verification failed');
  },

  async rejectPayment(paymentId: number, request: RejectPaymentRequest): Promise<PaymentResponse> {
    const res = await apiRequest<PaymentResponse>(`/finance/payments/${paymentId}/reject`, {
      method: 'PATCH',
      body: request,
    });
    return unwrap(res.data, 'Payment rejection failed');
  },

  async getStudentStatement(enrollmentId: number): Promise<StudentStatementResponse> {
    const res = await apiRequest<StudentStatementResponse>(
      `/finance/students/${enrollmentId}/statement`
    );
    return unwrap(res.data, 'Student fee statement unavailable');
  },
};

// ------------------------------------------------------------------ Marks

export const marksApi = {
  async listAssessments(params?: {
    termId?: number;
    classId?: number;
    subjectId?: number;
    status?: AssessmentStatus;
  }): Promise<AssessmentResponse[]> {
    const res = await apiRequest<AssessmentResponse[]>('/marks/assessments', {
      query: params,
    });
    return res.data ?? [];
  },

  async getAssessmentMarks(assessmentId: number): Promise<StudentMarkResponse[]> {
    const res = await apiRequest<StudentMarkResponse[]>(
      `/marks/assessments/${assessmentId}/entries`
    );
    return res.data ?? [];
  },

  async saveBulkMarks(
    assessmentId: number,
    request: BulkMarksRequest
  ): Promise<BulkMarksResponse> {
    const res = await apiRequest<BulkMarksResponse>(
      `/marks/assessments/${assessmentId}/entries`,
      {
        method: 'POST',
        body: request,
      }
    );
    return unwrap(res.data, 'Failed to save marks');
  },

  async submitAssessment(assessmentId: number): Promise<AssessmentResponse> {
    const res = await apiRequest<AssessmentResponse>(
      `/marks/assessments/${assessmentId}/submit`,
      { method: 'POST' }
    );
    return unwrap(res.data, 'Failed to submit assessment');
  },

  async approveAssessment(assessmentId: number): Promise<AssessmentResponse> {
    const res = await apiRequest<AssessmentResponse>(
      `/marks/assessments/${assessmentId}/approve`,
      { method: 'POST' }
    );
    return unwrap(res.data, 'Failed to approve assessment');
  },

  async publishAssessment(assessmentId: number): Promise<AssessmentResponse> {
    const res = await apiRequest<AssessmentResponse>(
      `/marks/assessments/${assessmentId}/publish`,
      { method: 'POST' }
    );
    return unwrap(res.data, 'Failed to publish assessment');
  },

  async reopenAssessment(assessmentId: number, reason?: string): Promise<AssessmentResponse> {
    const res = await apiRequest<AssessmentResponse>(
      `/marks/assessments/${assessmentId}/reopen`,
      {
        method: 'POST',
        body: reason ? { reason } : undefined,
      }
    );
    return unwrap(res.data, 'Failed to reopen assessment');
  },

  async getTermReportCard(
    enrollmentId: number,
    publishedOnly = false
  ): Promise<TermReportCardResponse> {
    const res = await apiRequest<TermReportCardResponse>(
      `/marks/report-cards/${enrollmentId}`,
      { query: { publishedOnly } }
    );
    return unwrap(res.data, 'Report card unavailable');
  },

  async updateTermReportComment(
    enrollmentId: number,
    request: UpdateTermReportCommentRequest
  ): Promise<TermReportCommentResponse> {
    const res = await apiRequest<TermReportCommentResponse>(
      `/marks/report-cards/${enrollmentId}/comments`,
      {
        method: 'PUT',
        body: request,
      }
    );
    return unwrap(res.data, 'Failed to save report card comment');
  },
};

// ------------------------------------------------------------------ Attendance

export const attendanceApi = {
  async getClassRegister(
    classId: number,
    termId: number,
    date: string
  ): Promise<AttendanceRecordResponse[]> {
    const res = await apiRequest<AttendanceRecordResponse[]>('/attendance/register', {
      query: { classId, termId, date },
    });
    return res.data ?? [];
  },

  async recordBulkAttendance(request: BulkAttendanceRequest): Promise<BulkAttendanceResponse> {
    const res = await apiRequest<BulkAttendanceResponse>('/attendance/bulk', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to save attendance');
  },

  async getAtRiskAbsentees(termId: number, minAbsences = 3): Promise<AtRiskAbsenteeResponse[]> {
    const res = await apiRequest<AtRiskAbsenteeResponse[]>('/attendance/at-risk', {
      query: { termId, minAbsences },
    });
    return res.data ?? [];
  },
};

// ------------------------------------------------------------------ AI & OCR

export const aiApi = {
  async chat(message: string): Promise<ChatResponse> {
    const res = await apiRequest<ChatResponse>('/ai/chat', {
      method: 'POST',
      body: { message },
    });
    return unwrap(res.data, 'AI assistant did not return a response');
  },

  async chatWithDocument(
    message: string,
    file: UploadFileAsset,
    folderName?: string
  ): Promise<ChatResponse> {
    const extra: Record<string, string | number> = { message };
    if (folderName && folderName.trim().length > 0) {
      extra.folderName = folderName.trim();
    }
    const res = await apiUpload<ChatResponse>('/ai/chat/with-document', file, extra);
    return unwrap(res.data, 'Unable to file document via AI assistant');
  },

  async draftReportComment(
    enrollmentId: number,
    tone = 'ENCOURAGING_AND_CONSTRUCTIVE'
  ): Promise<DraftReportCommentResponse> {
    const res = await apiRequest<DraftReportCommentResponse>('/ai/report-comments/draft', {
      method: 'POST',
      body: { enrollmentId, tone },
    });
    return unwrap(res.data, 'Failed to draft report comment');
  },

  async extractDepositSlip(file: UploadFileAsset): Promise<DepositSlipOcrResponse> {
    const res = await apiUpload<DepositSlipOcrResponse>('/ai/ocr/deposit-slip', file);
    return unwrap(res.data, 'Deposit slip OCR failed');
  },

  async extractEnrolmentForm(file: UploadFileAsset): Promise<EnrolmentFormOcrResponse> {
    const res = await apiUpload<EnrolmentFormOcrResponse>('/ai/ocr/enrolment-form', file);
    return unwrap(res.data, 'Enrolment form OCR failed');
  },

  async extractMarkSheet(
    file: UploadFileAsset,
    assessmentId: number
  ): Promise<MarkSheetOcrResponse> {
    const res = await apiUpload<MarkSheetOcrResponse>('/ai/ocr/mark-sheet', file, {
      assessmentId,
    });
    return unwrap(res.data, 'Mark sheet OCR failed');
  },
};

// ------------------------------------------------------------------ Headmaster (V7)

export const headApi = {
  async listFolders(): Promise<HeadFolderResponse[]> {
    const res = await apiRequest<HeadFolderResponse[]>('/head/folders');
    return res.data ?? [];
  },

  async createFolder(name: string, description?: string): Promise<HeadFolderResponse> {
    const res = await apiRequest<HeadFolderResponse>('/head/folders', {
      method: 'POST',
      body: { name, description },
    });
    return unwrap(res.data, 'Failed to create folder');
  },

  async listFolderDocuments(folderId: number): Promise<HeadDocumentResponse[]> {
    const res = await apiRequest<HeadDocumentResponse[]>(`/head/folders/${folderId}/documents`);
    return res.data ?? [];
  },

  async uploadFolderDocument(
    folderId: number,
    file: UploadFileAsset,
    title?: string
  ): Promise<HeadDocumentResponse> {
    const extra: Record<string, string | number> = {};
    if (title && title.trim().length > 0) {
      extra.title = title.trim();
    }
    const res = await apiUpload<HeadDocumentResponse>(
      `/head/folders/${folderId}/documents`,
      file,
      extra
    );
    return unwrap(res.data, 'Failed to upload document');
  },

  getDocumentDownloadUrl(documentId: number): string {
    const base = getApiBaseUrl().replace(/\/+$/, '');
    return `${base}/head/documents/${documentId}/download`;
  },

  async listStaff(): Promise<StaffMemberResponse[]> {
    const res = await apiRequest<StaffMemberResponse[]>('/head/staff');
    return res.data ?? [];
  },

  async assignStaffRole(
    userId: number,
    role: AssignableLeadershipRole
  ): Promise<StaffMemberResponse> {
    const res = await apiRequest<StaffMemberResponse>(`/head/staff/${userId}/role`, {
      method: 'PUT',
      body: { role },
    });
    return unwrap(res.data, 'Failed to assign staff role');
  },

  async getMarksProgress(): Promise<MarksProgressResponse> {
    const res = await apiRequest<MarksProgressResponse>('/head/marks-progress');
    return unwrap(res.data, 'Marks progress unavailable');
  },

  async getDashboard(): Promise<HeadDashboardResponse> {
    const res = await apiRequest<HeadDashboardResponse>('/head/dashboard');
    return unwrap(res.data, 'Head dashboard unavailable');
  },

  async getDeputyDashboard(): Promise<DeputyDashboardResponse> {
    const res = await apiRequest<DeputyDashboardResponse>('/head/deputy-dashboard');
    return unwrap(res.data, 'Deputy Head dashboard unavailable');
  },

  async getDirectory(): Promise<DirectoryResponse> {
    const res = await apiRequest<DirectoryResponse>('/head/directory');
    return unwrap(res.data, 'Staff & students directory unavailable');
  },

  async getAttendanceToday(): Promise<AttendanceTodayResponse> {
    const res = await apiRequest<AttendanceTodayResponse>('/head/attendance-today');
    return unwrap(res.data, 'Attendance today unavailable');
  },

  async createStudent(request: CreateHeadStudentRequest): Promise<StudentDirectoryItem> {
    const res = await apiRequest<StudentDirectoryItem>('/head/students', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to add student');
  },

  async createStaff(request: CreateHeadStaffRequest): Promise<StaffDirectoryItem> {
    const res = await apiRequest<StaffDirectoryItem>('/head/staff', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to add staff member');
  },

  async updateStaffStatus(
    userId: number,
    request: UpdateStaffStatusRequest
  ): Promise<StaffDirectoryItem> {
    const res = await apiRequest<StaffDirectoryItem>(`/head/staff/${userId}/status`, {
      method: 'PATCH',
      body: request,
    });
    return unwrap(res.data, 'Failed to update staff status');
  },

  async updateStudentStatus(
    studentId: number,
    request: UpdateStudentStatusRequest
  ): Promise<StudentDirectoryItem> {
    const res = await apiRequest<StudentDirectoryItem>(`/head/students/${studentId}/status`, {
      method: 'PATCH',
      body: request,
    });
    return unwrap(res.data, 'Failed to update student status');
  },
};
