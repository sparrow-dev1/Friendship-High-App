import { getApiBaseUrl } from '../config';
import { apiRequest, apiUpload, getApiAuthToken } from './client';
import {
  AccountantOverviewResponse,
  AdminCreateTicketRequest,
  AdminDashboardSummaryResponse,
  AdminOverviewResponse,
  AdminResolveRequest,
  AdminUpdateUserRequest,
  AdminUserItem,
  AppNotificationItem,
  BulkConfirmTimetableRequest,
  BulkConfirmTimetableResponse,
  ChangeAdminPasswordRequest,
  GenerateSchoolPeriodsRequest,
  SchoolPeriodItem,
  TimetableParsePreviewResponse,
  UpsertSchoolPeriodsRequest,
  PlatformStatusResponse,
  RegisterSchoolRequest,
  RegisterSchoolResponse,
  SchoolDetailResponse,
  SchoolStatus,
  SchoolSummaryItem,
  AnalyzeClassRequest,
  AnalyzeClassResponse,
  AssessmentResponse,
  AssessmentStatus,
  AssignHodRequest,
  AssignHodResponse,
  AssignSubjectTeacherRequest,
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
  ClassStudentRow,
  ClassSubjectTeacherItem,
  CreateDepartmentReportRequest,
  CreateHeadStaffRequest,
  CreateHeadStudentRequest,
  CreateManagedTermRequest,
  CreateSupportIssueRequest,
  DailySummaryResponse,
  DepartmentItem,
  DepartmentReportResponse,
  DepositSlipOcrResponse,
  DeputyDashboardResponse,
  DirectoryResponse,
  DraftCommentRequest,
  DraftCommentResponse,
  DraftReportCommentResponse,
  EnrolmentFormOcrResponse,
  EnrollmentResponse,
  ExerciseProgressResponse,
  ExerciseTargetResponse,
  HeadDashboardResponse,
  HeadDocumentResponse,
  HeadFolderResponse,
  HeadSchoolProfileResponse,
  HodAssessmentReviewItem,
  HodDepartmentOverviewResponse,
  LateMarksFollowUpItem,
  LogExerciseRequest,
  LogExerciseResponse,
  LoginRequest,
  LoginResponse,
  ManagedClassItem,
  ManagedTermItem,
  ManualPaymentRequest,
  MarkSheetOcrResponse,
  MarksProgressResponse,
  NextStudentIdResponse,
  OcrScanResponse,
  ParentDashboardResponse,
  ParsedTimetableEntry,
  PaymentResponse,
  PaymentStatus,
  PaynowInitiateRequest,
  PaynowInitiateResponse,
  PaynowStatusResponse,
  ProgressPeriod,
  PublishTimetableRequest,
  PublishTimetableResponse,
  ReceiptPopResponse,
  RecordMarksRequest,
  RecordMarksResponse,
  RejectPaymentRequest,
  ResolvePasswordResetRequest,
  SaveRegisterRequest,
  SaveRegisterResponse,
  SchoolClassResponse,
  SchoolTargetItem,
  SchoolTargetsOverviewResponse,
  SendStaffReminderRequest,
  StaffDirectoryItem,
  StaffMemberResponse,
  StaffPerformanceItem,
  StaffReminderResponse,
  StudentDirectoryItem,
  StudentLedgerRow,
  StudentMarkResponse,
  StudentOverviewResponse,
  StudentStatementResponse,
  SubjectResponse,
  SupportRequestItem,
  TeacherCheckInRequest,
  TeacherCheckInResponse,
  TeacherMyClassesResponse,
  TeacherOptionItem,
  TeacherTodayResponse,
  TermReportCardResponse,
  TermReportCommentResponse,
  TermResponse,
  TimetableSlotResponse,
  TimetableUploadPreviewResponse,
  UnreadNotificationsResponse,
  UpdateHeadSchoolProfileRequest,
  UpdatePlatformSettingsRequest,
  UpdateSchoolRequest,
  UpdateStaffStatusRequest,
  UpdateStudentStatusRequest,
  UpdateTermReportCommentRequest,
  UploadFileAsset,
  UpsertClassRequest,
  UpsertExerciseTargetRequest,
  UpsertSchoolTargetRequest,
  UpsertTimetableSlotRequest,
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

  async forgotPassword(usernameOrEmail: string, note?: string): Promise<{
    message: string;
    resetCodePreview: string | null;
    expiresInMinutes: number;
  }> {
    const res = await apiRequest<{
      message: string;
      resetCodePreview: string | null;
      expiresInMinutes: number;
    }>('/auth/forgot-password', {
      method: 'POST',
      body: { usernameOrEmail, note },
      skipAuth: true,
    });
    return unwrap(res.data, 'Unable to submit password reset request');
  },

  async resetPassword(request: {
    usernameOrEmail: string;
    resetCode: string;
    newPassword: string;
  }): Promise<void> {
    await apiRequest<void>('/auth/reset-password', {
      method: 'POST',
      body: request,
      skipAuth: true,
    });
  },

  async changePassword(request: ChangeAdminPasswordRequest): Promise<string> {
    const res = await apiRequest<string>('/auth/change-password', {
      method: 'POST',
      body: request,
    });
    return res.data ?? 'Password updated successfully.';
  },
};

// ------------------------------------------------------------------ Students

export const studentsApi = {
  async getNextId(classId: number): Promise<NextStudentIdResponse> {
    const res = await apiRequest<NextStudentIdResponse>('/students/next-id', {
      query: { classId },
    });
    return unwrap(res.data, 'Unable to generate Student ID');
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

  async createSubject(request: {
    code: string;
    name: string;
    department?: string;
  }): Promise<SubjectResponse> {
    const res = await apiRequest<SubjectResponse>('/academics/subjects', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to create subject');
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

  async getStaffPerformance(): Promise<StaffPerformanceItem[]> {
    const res = await apiRequest<StaffPerformanceItem[]>('/head/staff-performance');
    return res.data ?? [];
  },

  async sendStaffReminder(
    userId: number,
    request: SendStaffReminderRequest
  ): Promise<StaffReminderResponse> {
    const res = await apiRequest<StaffReminderResponse>(`/head/staff/${userId}/remind`, {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to send reminder');
  },

  async listManagedTerms(): Promise<ManagedTermItem[]> {
    const res = await apiRequest<ManagedTermItem[]>('/head/terms');
    return res.data ?? [];
  },

  async createManagedTerm(request: CreateManagedTermRequest): Promise<ManagedTermItem> {
    const res = await apiRequest<ManagedTermItem>('/head/terms', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to create term');
  },

  async activateManagedTerm(termId: number): Promise<ManagedTermItem> {
    const res = await apiRequest<ManagedTermItem>(`/head/terms/${termId}/activate`, {
      method: 'PATCH',
    });
    return unwrap(res.data, 'Failed to set active term');
  },

  async toggleTermLock(termId: number, locked: boolean): Promise<ManagedTermItem> {
    const res = await apiRequest<ManagedTermItem>(`/head/terms/${termId}/lock`, {
      method: 'PATCH',
      body: { locked },
    });
    return unwrap(res.data, 'Failed to update term lock');
  },

  async getSchoolTargets(): Promise<SchoolTargetsOverviewResponse> {
    const res = await apiRequest<SchoolTargetsOverviewResponse>('/head/targets');
    return unwrap(res.data, 'Unable to load school targets');
  },

  async upsertSchoolTarget(request: UpsertSchoolTargetRequest): Promise<SchoolTargetItem> {
    const res = await apiRequest<SchoolTargetItem>('/head/targets', {
      method: 'PUT',
      body: request,
    });
    return unwrap(res.data, 'Failed to save targets');
  },

  async getLateMarksFollowUps(): Promise<LateMarksFollowUpItem[]> {
    const res = await apiRequest<LateMarksFollowUpItem[]>('/head/late-marks');
    return res.data ?? [];
  },

  async getSchoolProfile(): Promise<HeadSchoolProfileResponse> {
    const res = await apiRequest<HeadSchoolProfileResponse>('/head/school-profile');
    return unwrap(res.data, 'Unable to load school profile');
  },

  async updateSchoolProfile(
    request: UpdateHeadSchoolProfileRequest
  ): Promise<HeadSchoolProfileResponse> {
    const res = await apiRequest<HeadSchoolProfileResponse>('/head/school-profile', {
      method: 'PATCH',
      body: request,
    });
    return unwrap(res.data, 'Unable to update school profile');
  },
};

// ------------------------------------------------------------------ Senior Master (V10)

export const seniorMasterApi = {
  async listTargets(): Promise<ExerciseTargetResponse[]> {
    const res = await apiRequest<ExerciseTargetResponse[]>('/senior-master/targets');
    return res.data ?? [];
  },

  async createTarget(request: UpsertExerciseTargetRequest): Promise<ExerciseTargetResponse> {
    const res = await apiRequest<ExerciseTargetResponse>('/senior-master/targets', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to save exercise target');
  },

  async updateTarget(
    id: number,
    request: UpsertExerciseTargetRequest
  ): Promise<ExerciseTargetResponse> {
    const res = await apiRequest<ExerciseTargetResponse>(`/senior-master/targets/${id}`, {
      method: 'PUT',
      body: request,
    });
    return unwrap(res.data, 'Failed to update exercise target');
  },

  async listTimetable(classId?: number): Promise<TimetableSlotResponse[]> {
    const res = await apiRequest<TimetableSlotResponse[]>('/senior-master/timetable', {
      query: { classId },
    });
    return res.data ?? [];
  },

  async createTimetableSlot(request: UpsertTimetableSlotRequest): Promise<TimetableSlotResponse> {
    const res = await apiRequest<TimetableSlotResponse>('/senior-master/timetable', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to save timetable slot');
  },

  async updateTimetableSlot(
    id: number,
    request: UpsertTimetableSlotRequest
  ): Promise<TimetableSlotResponse> {
    const res = await apiRequest<TimetableSlotResponse>(`/senior-master/timetable/${id}`, {
      method: 'PUT',
      body: request,
    });
    return unwrap(res.data, 'Failed to update timetable slot');
  },

  async listTeachers(): Promise<TeacherOptionItem[]> {
    const res = await apiRequest<TeacherOptionItem[]>('/senior-master/teachers');
    return res.data ?? [];
  },

  async getProgress(period: ProgressPeriod = 'WEEKLY'): Promise<ExerciseProgressResponse> {
    const res = await apiRequest<ExerciseProgressResponse>('/senior-master/progress', {
      query: { period },
    });
    return unwrap(res.data, 'Exercise progress unavailable');
  },

  async uploadTimetable(file: UploadFileAsset): Promise<TimetableUploadPreviewResponse> {
    const res = await apiUpload<TimetableUploadPreviewResponse>(
      '/senior-master/timetable/upload',
      file
    );
    return unwrap(res.data, 'Failed to parse timetable document');
  },

  async publishTimetable(request: PublishTimetableRequest): Promise<PublishTimetableResponse> {
    const res = await apiRequest<PublishTimetableResponse>('/senior-master/timetable/publish', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to publish timetable');
  },

  async listManagedClasses(): Promise<ManagedClassItem[]> {
    const res = await apiRequest<ManagedClassItem[]>('/senior-master/classes');
    return res.data ?? [];
  },

  async createClass(request: UpsertClassRequest): Promise<ManagedClassItem> {
    const res = await apiRequest<ManagedClassItem>('/senior-master/classes', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to create class');
  },

  async updateClass(id: number, request: UpsertClassRequest): Promise<ManagedClassItem> {
    const res = await apiRequest<ManagedClassItem>(`/senior-master/classes/${id}`, {
      method: 'PUT',
      body: request,
    });
    return unwrap(res.data, 'Failed to update class');
  },

  async assignSubjectTeacher(
    classId: number,
    request: AssignSubjectTeacherRequest
  ): Promise<ClassSubjectTeacherItem> {
    const res = await apiRequest<ClassSubjectTeacherItem>(
      `/senior-master/classes/${classId}/subject-teachers`,
      {
        method: 'POST',
        body: request,
      }
    );
    return unwrap(res.data, 'Failed to assign subject teacher');
  },

  async removeSubjectTeacher(classId: number, allocationId: number): Promise<void> {
    await apiRequest(`/senior-master/classes/${classId}/subject-teachers/${allocationId}`, {
      method: 'DELETE',
    });
  },
};

export const schoolPeriodsApi = {
  async list(): Promise<SchoolPeriodItem[]> {
    const res = await apiRequest<SchoolPeriodItem[]>('/school/periods');
    return res.data ?? [];
  },

  async save(request: UpsertSchoolPeriodsRequest): Promise<SchoolPeriodItem[]> {
    const res = await apiRequest<SchoolPeriodItem[]>('/school/periods', {
      method: 'POST',
      body: request,
    });
    return res.data ?? [];
  },

  async generate(request: GenerateSchoolPeriodsRequest): Promise<SchoolPeriodItem[]> {
    const res = await apiRequest<SchoolPeriodItem[]>('/school/periods/generate', {
      method: 'POST',
      body: request,
    });
    return res.data ?? [];
  },

  async remove(id: number, force = false): Promise<void> {
    await apiRequest<void>(`/school/periods/${id}`, {
      method: 'DELETE',
      query: force ? { force: true } : undefined,
    });
  },
};

export const timetablesApi = {
  async downloadCsvTemplate(): Promise<string> {
    const baseUrl = getApiBaseUrl();
    const token = getApiAuthToken();
    const response = await fetch(`${baseUrl}/timetables/template`, {
      method: 'GET',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      throw new Error(`Unable to download template (${response.status})`);
    }
    return response.text();
  },

  async parse(file: UploadFileAsset): Promise<TimetableParsePreviewResponse> {
    const res = await apiUpload<TimetableParsePreviewResponse>('/timetables/parse', file);
    return unwrap(res.data, 'Failed to parse timetable file');
  },

  async bulkConfirm(request: BulkConfirmTimetableRequest): Promise<BulkConfirmTimetableResponse> {
    const res = await apiRequest<BulkConfirmTimetableResponse>('/timetables/bulk-confirm', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to save confirmed timetable');
  },
};

// ------------------------------------------------------------------ Teacher, H.O.D. & Leadership (V12)

export const teacherHodApi = {
  async listDepartments(): Promise<DepartmentItem[]> {
    const res = await apiRequest<DepartmentItem[]>('/leadership/departments');
    return res.data ?? [];
  },

  async createDepartment(request: {
    name: string;
    code?: string;
    hodUserId?: number;
  }): Promise<DepartmentItem> {
    const res = await apiRequest<DepartmentItem>('/leadership/departments', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to create department');
  },

  async assignHod(staffUserId: number, request: AssignHodRequest): Promise<AssignHodResponse> {
    const res = await apiRequest<AssignHodResponse>(`/leadership/staff/${staffUserId}/assign-hod`, {
      method: 'PATCH',
      body: request,
    });
    return unwrap(res.data, 'Failed to update H.O.D. assignment');
  },

  async getTodayAttendanceCheckIn(): Promise<TeacherCheckInResponse> {
    const res = await apiRequest<TeacherCheckInResponse>('/teacher/attendance/today');
    return unwrap(res.data, 'Attendance check-in status unavailable');
  },

  async checkInAttendanceWithGps(request: TeacherCheckInRequest): Promise<TeacherCheckInResponse> {
    const res = await apiRequest<TeacherCheckInResponse>('/teacher/attendance/check-in', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Attendance check-in failed');
  },

  async getMyClasses(): Promise<TeacherMyClassesResponse> {
    const res = await apiRequest<TeacherMyClassesResponse>('/teacher/my-classes');
    return unwrap(res.data, 'My classes unavailable');
  },

  async getTodayTimetable(): Promise<TeacherTodayResponse> {
    const res = await apiRequest<TeacherTodayResponse>('/teacher/timetable/today');
    return unwrap(res.data, 'Teacher timetable unavailable');
  },

  async getClassStudents(classId: number): Promise<ClassStudentRow[]> {
    const res = await apiRequest<ClassStudentRow[]>(`/teacher/classes/${classId}/students`);
    return res.data ?? [];
  },

  async saveRegister(request: SaveRegisterRequest): Promise<SaveRegisterResponse> {
    const res = await apiRequest<SaveRegisterResponse>('/teacher/registers', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to save register');
  },

  async logExercise(request: LogExerciseRequest): Promise<LogExerciseResponse> {
    const res = await apiRequest<LogExerciseResponse>('/teacher/exercises', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to log exercise');
  },

  async recordMarks(request: RecordMarksRequest): Promise<RecordMarksResponse> {
    const res = await apiRequest<RecordMarksResponse>('/teacher/marks', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to record marks');
  },

  async ocrScanMarkSheet(classId: number, file: UploadFileAsset): Promise<OcrScanResponse> {
    const res = await apiUpload<OcrScanResponse>('/teacher/marks/ocr-scan', file, { classId });
    return unwrap(res.data, 'Mark sheet OCR scan failed');
  },

  async draftStudentComment(request: DraftCommentRequest): Promise<DraftCommentResponse> {
    const res = await apiRequest<DraftCommentResponse>('/teacher/marks/draft-comment', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to draft student comment');
  },

  async analyzeClassMarks(request: AnalyzeClassRequest): Promise<AnalyzeClassResponse> {
    const res = await apiRequest<AnalyzeClassResponse>('/teacher/marks/analyze-class', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Class analysis unavailable');
  },

  async getDepartmentOverview(): Promise<HodDepartmentOverviewResponse> {
    const res = await apiRequest<HodDepartmentOverviewResponse>('/hod/department/overview');
    return unwrap(res.data, 'Department overview unavailable');
  },

  async verifyDepartmentAssessment(assessmentId: number): Promise<HodAssessmentReviewItem> {
    const res = await apiRequest<HodAssessmentReviewItem>(
      `/hod/department/assessments/${assessmentId}/verify`,
      { method: 'POST' }
    );
    return unwrap(res.data, 'Failed to verify assessment');
  },

  async createDepartmentReport(
    request: CreateDepartmentReportRequest
  ): Promise<DepartmentReportResponse> {
    const res = await apiRequest<DepartmentReportResponse>('/hod/department/reports', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to submit department report');
  },
};

// ------------------------------------------------------------------ Student / Parent & Paynow (V13)

export const studentPaynowApi = {
  async getOverview(): Promise<StudentOverviewResponse> {
    const res = await apiRequest<StudentOverviewResponse>('/student/overview');
    return unwrap(res.data, 'Student overview unavailable');
  },

  async initiatePaynow(request: PaynowInitiateRequest): Promise<PaynowInitiateResponse> {
    const res = await apiRequest<PaynowInitiateResponse>('/payments/paynow/initiate', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to initiate Paynow payment');
  },

  async getPaynowStatus(reference: string): Promise<PaynowStatusResponse> {
    const res = await apiRequest<PaynowStatusResponse>(
      `/payments/paynow/${encodeURIComponent(reference)}/status`
    );
    return unwrap(res.data, 'Payment status unavailable');
  },
};

// ------------------------------------------------------------------ Accountant (V14)

export const accountantApi = {
  async getOverview(): Promise<AccountantOverviewResponse> {
    const res = await apiRequest<AccountantOverviewResponse>('/accountant/overview');
    return unwrap(res.data, 'Accountant overview unavailable');
  },

  async listPayments(
    status: 'PAID' | 'OWING' = 'PAID',
    currency: 'ALL' | 'USD' | 'ZiG' = 'ALL',
    q?: string
  ): Promise<StudentLedgerRow[]> {
    const res = await apiRequest<StudentLedgerRow[]>('/accountant/payments', {
      query: { status, currency, q: q && q.trim().length > 0 ? q.trim() : undefined },
    });
    return res.data ?? [];
  },

  async recordManualPayment(request: ManualPaymentRequest): Promise<ReceiptPopResponse> {
    const res = await apiRequest<ReceiptPopResponse>('/accountant/payments/manual', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Failed to record manual payment');
  },

  async getReceiptPop(receiptId: number): Promise<ReceiptPopResponse> {
    const res = await apiRequest<ReceiptPopResponse>(`/accountant/receipts/${receiptId}/pop`);
    return unwrap(res.data, 'Receipt POP unavailable');
  },
};


// ------------------------------------------------------------------ Staff Support & Admin (V16)

export const supportApi = {
  async submitIssue(request: CreateSupportIssueRequest): Promise<SupportRequestItem> {
    const res = await apiRequest<SupportRequestItem>('/support/issues', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Unable to submit issue');
  },

  async listMyIssues(): Promise<SupportRequestItem[]> {
    const res = await apiRequest<SupportRequestItem[]>('/support/my-issues');
    return res.data ?? [];
  },
};

export const adminApi = {
  async getDashboardSummary(): Promise<AdminDashboardSummaryResponse> {
    const res = await apiRequest<AdminDashboardSummaryResponse>('/admin/dashboard/summary');
    return unwrap(res.data, 'Platform dashboard summary unavailable');
  },

  async getOverview(): Promise<AdminOverviewResponse> {
    const res = await apiRequest<AdminOverviewResponse>('/admin/overview');
    return unwrap(res.data, 'Admin overview unavailable');
  },

  async listSchools(): Promise<SchoolSummaryItem[]> {
    const res = await apiRequest<SchoolSummaryItem[]>('/admin/schools');
    return res.data ?? [];
  },

  async registerSchool(request: RegisterSchoolRequest): Promise<RegisterSchoolResponse> {
    const res = await apiRequest<RegisterSchoolResponse>('/admin/schools', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Unable to register school');
  },

  async getSchoolDetail(
    schoolId: number,
    params?: { q?: string; role?: string }
  ): Promise<SchoolDetailResponse> {
    const res = await apiRequest<SchoolDetailResponse>(`/admin/schools/${schoolId}`, {
      query: params,
    });
    return unwrap(res.data, 'Unable to load school details');
  },

  async updateSchool(
    schoolId: number,
    request: UpdateSchoolRequest
  ): Promise<SchoolSummaryItem> {
    const res = await apiRequest<SchoolSummaryItem>(`/admin/schools/${schoolId}`, {
      method: 'PATCH',
      body: request,
    });
    return unwrap(res.data, 'Unable to update school configuration');
  },

  async updateSchoolStatus(
    schoolId: number,
    status: SchoolStatus
  ): Promise<SchoolSummaryItem> {
    const res = await apiRequest<SchoolSummaryItem>(`/admin/schools/${schoolId}/status`, {
      method: 'PATCH',
      body: { status },
    });
    return unwrap(res.data, 'Unable to update school status');
  },

  async listRequests(params?: {
    schoolId?: number | null;
    status?: string;
    type?: string;
  }): Promise<SupportRequestItem[]> {
    const res = await apiRequest<SupportRequestItem[]>('/admin/requests', {
      query: {
        schoolId: params?.schoolId ?? undefined,
        status: params?.status,
        type: params?.type,
      },
    });
    return res.data ?? [];
  },

  async createRequest(request: AdminCreateTicketRequest): Promise<SupportRequestItem> {
    const res = await apiRequest<SupportRequestItem>('/admin/requests', {
      method: 'POST',
      body: request,
    });
    return unwrap(res.data, 'Unable to create support ticket');
  },

  async resolveRequest(
    requestId: number,
    request: AdminResolveRequest = {}
  ): Promise<SupportRequestItem> {
    const res = await apiRequest<SupportRequestItem>(`/admin/requests/${requestId}/resolve`, {
      method: 'PATCH',
      body: request,
    });
    return unwrap(res.data, 'Unable to resolve request');
  },

  async resolvePasswordReset(
    requestId: number,
    request: ResolvePasswordResetRequest
  ): Promise<SupportRequestItem> {
    const res = await apiRequest<SupportRequestItem>(`/admin/requests/${requestId}/resolve`, {
      method: 'PATCH',
      body: request,
    });
    return unwrap(res.data, 'Unable to reset password');
  },

  async resolveIssue(requestId: number, resolutionNote?: string): Promise<SupportRequestItem> {
    const res = await apiRequest<SupportRequestItem>(`/admin/requests/${requestId}/resolve`, {
      method: 'PATCH',
      body: { resolutionNote },
    });
    return unwrap(res.data, 'Unable to resolve issue');
  },

  async listUsers(): Promise<AdminUserItem[]> {
    const res = await apiRequest<AdminUserItem[]>('/admin/users');
    return res.data ?? [];
  },

  async resetUserPassword(userId: number, newPassword: string): Promise<string> {
    const res = await apiRequest<string>(`/admin/users/${userId}/reset-password`, {
      method: 'POST',
      body: { newPassword },
    });
    return res.data ?? 'Password reset successfully.';
  },

  async updateUser(userId: number, request: AdminUpdateUserRequest): Promise<AdminUserItem> {
    const res = await apiRequest<AdminUserItem>(`/admin/users/${userId}`, {
      method: 'PATCH',
      body: request,
    });
    return unwrap(res.data, 'Unable to update user');
  },

  async getPlatformStatus(): Promise<PlatformStatusResponse> {
    const res = await apiRequest<PlatformStatusResponse>('/admin/platform/status');
    return unwrap(res.data, 'Platform status unavailable');
  },

  async updatePlatformSettings(
    request: UpdatePlatformSettingsRequest
  ): Promise<PlatformStatusResponse> {
    const res = await apiRequest<PlatformStatusResponse>('/admin/platform/settings', {
      method: 'PATCH',
      body: request,
    });
    return unwrap(res.data, 'Unable to update platform settings');
  },

  async changeOwnPassword(request: ChangeAdminPasswordRequest): Promise<string> {
    const res = await apiRequest<string>('/admin/profile/change-password', {
      method: 'POST',
      body: request,
    });
    return res.data ?? 'Password updated successfully.';
  },
};

// ------------------------------------------------------------------ Notifications & Push

export const notificationsApi = {
  async getUnread(): Promise<UnreadNotificationsResponse> {
    const res = await apiRequest<UnreadNotificationsResponse>('/notifications/unread');
    return res.data ?? { unreadCount: 0, notifications: [] };
  },

  async markAsRead(id: number): Promise<void> {
    await apiRequest<void>(`/notifications/${id}/read`, {
      method: 'PATCH',
    });
  },

  async registerPushToken(expoPushToken: string): Promise<void> {
    await apiRequest<void>('/notifications/push-token', {
      method: 'POST',
      body: { expoPushToken },
    });
  },
};

// ------------------------------------------------------------------ Parent Portal

export const parentApi = {
  async getDashboard(): Promise<ParentDashboardResponse> {
    const res = await apiRequest<ParentDashboardResponse>('/parent/dashboard');
    return unwrap(res.data, 'Parent dashboard unavailable');
  },
};
