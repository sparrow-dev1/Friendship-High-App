// Strict TypeScript interfaces matching Friendship High Spring Boot 3 DTOs

export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
  timestamp?: string;
}

// ------------------------------------------------------------------ Auth

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  username: string;
  fullName: string;
  roles: string[];
}

export interface UserProfileResponse {
  id: number;
  username: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
}

// ------------------------------------------------------------------ Academics

export interface TermResponse {
  id: number;
  academicYearId: number;
  academicYearName: string;
  name: string;
  startDate: string;
  endDate: string;
  current: boolean;
}

export interface SchoolClassResponse {
  id: number;
  formLevel: number;
  streamName: string;
  displayName: string;
  capacity: number;
  active: boolean;
}

export interface SubjectResponse {
  id: number;
  code: string;
  name: string;
  department: string | null;
  active: boolean;
}

export interface EnrollmentResponse {
  id: number;
  studentId: number;
  admissionNumber: string;
  studentFullName: string;
  academicYearId: number;
  academicYearName: string;
  termId: number;
  termName: string;
  classId: number;
  classDisplayName: string;
  status: string;
  enrolledDate: string;
  remarks: string | null;
}

// ------------------------------------------------------------------ Finance

export type Currency = 'USD' | 'ZiG';
export type PaymentMethod = 'BANK_DEPOSIT' | 'ZIPIT' | 'ECOCASH' | 'POS_SWIPE' | 'REVERSAL';
export type PaymentStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED' | 'REVERSED';
export type InvoiceStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID';

export interface CapturePaymentRequest {
  enrollmentId: number;
  invoiceId?: number;
  currency: Currency;
  amount: number;
  paymentMethod: Exclude<PaymentMethod, 'REVERSAL'>;
  bankName?: string;
  bankReference: string;
  depositDate: string; // YYYY-MM-DD
  exchangeRateSnapshot?: number;
  notes?: string;
}

export interface RejectPaymentRequest {
  reason: string;
}

export interface PaymentResponse {
  id: number;
  enrollmentId: number;
  invoiceId: number | null;
  invoiceNumber: string | null;
  currency: Currency;
  amount: number;
  paymentMethod: PaymentMethod;
  bankName: string | null;
  bankReference: string;
  depositDate: string;
  status: PaymentStatus;
  reversedPaymentId: number | null;
  exchangeRateSnapshot: number | null;
  notes: string | null;
  capturedBy: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdAt: string;
  receiptNumber: string | null;
}

export interface ReceiptResponse {
  id: number;
  receiptNumber: string;
  paymentId: number;
  currency: Currency;
  amount: number;
  paymentMethod: PaymentMethod;
  bankReference: string;
  paymentStatus: PaymentStatus;
  issuedAt: string;
  issuedBy: string;
}

export interface VerifyPaymentResponse {
  payment: PaymentResponse;
  receipt: ReceiptResponse;
  invoiceStatus: InvoiceStatus | null;
}

export interface ItemAllocation {
  itemCode: string;
  description: string;
  priorityOrder: number;
  amount: number;
  allocated: number;
  outstanding: number;
}

export interface CurrencyBalance {
  currency: Currency;
  totalInvoiced: number;
  totalVerifiedPaid: number;
  pendingVerificationAmount: number;
  outstandingBalance: number;
  invoiceNumber: string | null;
  invoiceStatus: InvoiceStatus | null;
  allocations: ItemAllocation[];
}

export interface InvoiceItemResponse {
  id: number;
  feeStructureId: number;
  itemCode: string;
  description: string;
  amount: number;
  priorityOrder: number;
}

export interface InvoiceResponse {
  id: number;
  invoiceNumber: string;
  enrollmentId: number;
  currency: Currency;
  totalAmount: number;
  status: InvoiceStatus;
  issuedDate: string;
  dueDate: string | null;
  items: InvoiceItemResponse[];
}

export interface StudentStatementResponse {
  enrollmentId: number;
  studentId: number;
  admissionNumber: string;
  studentName: string;
  termName: string;
  academicYear: string;
  className: string;
  balances: CurrencyBalance[];
  invoices: InvoiceResponse[];
  payments: PaymentResponse[];
  receipts: ReceiptResponse[];
  generatedAt: string;
}

export interface MethodBreakdown {
  paymentMethod: PaymentMethod;
  count: number;
  amount: number;
}

export interface CurrencyDailySummary {
  currency: Currency;
  grossCollected: number;
  reversals: number;
  netCollected: number;
  verifiedCount: number;
  reversalCount: number;
  pendingCapturedCount: number;
  pendingCapturedAmount: number;
  byMethod: MethodBreakdown[];
}

export interface DailySummaryResponse {
  date: string;
  timeZone: string;
  currencies: CurrencyDailySummary[];
}

// ------------------------------------------------------------------ Marks

export type AssessmentStatus = 'DRAFT' | 'SUBMITTED' | 'HOD_APPROVED' | 'PUBLISHED';
export type AssessmentType = 'COURSEWORK' | 'MID_TERM' | 'END_OF_TERM_PAPER' | 'PRACTICAL';

export interface AssessmentResponse {
  id: number;
  academicYearId: number;
  academicYearName: string;
  termId: number;
  termName: string;
  classId: number;
  className: string;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  name: string;
  assessmentType: AssessmentType;
  maxScore: number;
  weightPercentage: number;
  status: AssessmentStatus;
  createdById: number | null;
  createdByName: string | null;
  approvedById: number | null;
  approvedByName: string | null;
  approvedAt: string | null;
  createdAt: string;
}

export interface StudentMarkEntryRequest {
  enrollmentId: number;
  rawScore?: number;
  absent: boolean;
  teacherComment?: string;
}

export interface BulkMarksRequest {
  marks: StudentMarkEntryRequest[];
}

export interface StudentMarkResponse {
  id: number;
  assessmentId: number;
  enrollmentId: number;
  studentId: number;
  admissionNumber: string;
  studentName: string;
  rawScore: number | null;
  absent: boolean;
  percentage: number | null;
  teacherComment: string | null;
  enteredById: number | null;
  enteredByName: string | null;
  updatedAt: string;
}

export interface BulkMarksResponse {
  assessmentId: number;
  assessmentName: string;
  status: AssessmentStatus;
  createdCount: number;
  updatedCount: number;
  marks: StudentMarkResponse[];
}

export interface AssessmentMarkBreakdown {
  assessmentId: number;
  assessmentName: string;
  assessmentType: AssessmentType;
  rawScore: number | null;
  maxScore: number;
  weightPercentage: number;
  weightedContribution: number | null;
  absent: boolean;
  teacherComment: string | null;
}

export interface SubjectReportLine {
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  weightedPercentage: number | null;
  totalWeightAssessed: number;
  grade: string | null;
  gradeDescriptor: string | null;
  assessments: AssessmentMarkBreakdown[];
}

export interface TermReportCardResponse {
  enrollmentId: number;
  studentId: number;
  admissionNumber: string;
  studentName: string;
  academicYearId: number;
  academicYearName: string;
  termId: number;
  termName: string;
  classId: number;
  className: string;
  published: boolean;
  classPosition: number | null;
  classSize: number | null;
  overallAverage: number | null;
  overallGrade: string | null;
  daysPresent: number;
  daysAbsent: number;
  daysLate: number;
  daysExcused: number;
  daysTotal: number;
  formTeacherComment: string | null;
  headComment: string | null;
  subjects: SubjectReportLine[];
}

export interface UpdateTermReportCommentRequest {
  formTeacherComment?: string;
  headComment?: string;
  published?: boolean;
}

export interface TermReportCommentResponse {
  id: number;
  enrollmentId: number;
  formTeacherComment: string | null;
  headComment: string | null;
  published: boolean;
  updatedAt: string;
}

// ------------------------------------------------------------------ Attendance

export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';

export interface AttendanceEntryRequest {
  enrollmentId: number;
  status: AttendanceStatus;
  remarks?: string;
}

export interface BulkAttendanceRequest {
  classId: number;
  termId: number;
  attendanceDate: string; // YYYY-MM-DD
  records: AttendanceEntryRequest[];
}

export interface AttendanceRecordResponse {
  id: number;
  enrollmentId: number;
  studentId: number;
  admissionNumber: string;
  studentName: string;
  classId: number;
  className: string;
  termId: number;
  attendanceDate: string;
  status: AttendanceStatus;
  remarks: string | null;
  recordedById: number | null;
  recordedByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BulkAttendanceResponse {
  classId: number;
  className: string;
  termId: number;
  termName: string;
  attendanceDate: string;
  createdCount: number;
  updatedCount: number;
  records: AttendanceRecordResponse[];
}

export interface AtRiskAbsenteeResponse {
  enrollmentId: number;
  studentId: number;
  admissionNumber: string;
  studentName: string;
  classId: number;
  className: string;
  termId: number;
  termName: string;
  unexcusedAbsences: number;
  totalDaysRecorded: number;
  lastAbsenceDate: string | null;
}

export interface StudentAttendanceSummaryResponse {
  enrollmentId: number;
  studentId: number;
  admissionNumber: string;
  studentName: string;
  classId: number;
  className: string;
  termId: number;
  termName: string;
  totalDaysRecorded: number;
  daysPresent: number;
  daysLate: number;
  daysAbsent: number;
  daysExcused: number;
  records: AttendanceRecordResponse[];
}

// ------------------------------------------------------------------ AI & OCR

export interface ChatRequest {
  message: string;
}

export interface ChatResponse {
  reply: string;
  model: string;
  aiConfigured: boolean;
  contextScopesUsed: string[];
  timestamp: string;
  printable?: boolean;
  suggestedDocumentTitle?: string | null;
  savedDocumentId?: number | null;
  savedDocumentFileName?: string | null;
  savedFolderName?: string | null;
  downloadPath?: string | null;
}

export interface DepositSlipOcrResponse {
  draftOnly: boolean;
  aiConfigured: boolean;
  warning: string | null;
  amount: number | null;
  currency: string | null;
  paymentMethod: string | null;
  bankName: string | null;
  bankReference: string | null;
  depositDate: string | null;
  studentNameHint: string | null;
  admissionNumberHint: string | null;
  notes: string | null;
}

export interface EnrolmentFormOcrResponse {
  draftOnly: boolean;
  aiConfigured: boolean;
  warning: string | null;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  address: string | null;
  guardianFirstName: string | null;
  guardianLastName: string | null;
  guardianPhonePrimary: string | null;
  guardianRelationship: string | null;
  previousSchool: string | null;
  streamHint: string | null;
  notes: string | null;
}

export interface MarkSheetRowDraft {
  admissionNumber: string | null;
  studentName: string | null;
  matchedEnrollmentId: number | null;
  matchedAdmissionNumber: string | null;
  matchedStudentName: string | null;
  matched: boolean;
  rawScore: number | null;
  isAbsent: boolean;
  confidence: number | null;
  warning: string | null;
}

export interface MarkSheetOcrResponse {
  assessmentId: number;
  assessmentName: string;
  maxScore: number;
  draftOnly: boolean;
  aiConfigured: boolean;
  warning: string | null;
  totalExtracted: number;
  matchedCount: number;
  rows: MarkSheetRowDraft[];
}

export interface DraftReportCommentRequest {
  enrollmentId: number;
  tone?: string;
}

export interface DraftReportCommentResponse {
  enrollmentId: number;
  studentName: string;
  termName: string;
  className: string;
  tone: string;
  draftComment: string;
  absentOrMissingFlags: string[];
  aiConfigured: boolean;
  model: string;
  generatedAt: string;
}

export interface UploadFileAsset {
  uri: string;
  name: string;
  type: string;
}

// ------------------------------------------------------------------ Headmaster (V7)

export interface HeadFolderResponse {
  id: number;
  name: string;
  description: string | null;
  documentCount: number;
  createdAt: string;
  scope?: string;
  readOnly?: boolean;
}

export interface HeadDocumentResponse {
  id: number;
  folderId: number;
  folderName: string;
  title: string;
  fileName: string;
  contentType: string;
  fileSize: number;
  uploadedByName: string;
  createdAt: string;
}

export type AssignableLeadershipRole =
  | 'DEPUTY_HEAD'
  | 'SENIOR_MASTER'
  | 'BURSAR'
  | 'ACCOUNTS_CLERK';

export interface StaffMemberResponse {
  id: number;
  username: string;
  fullName: string;
  email: string;
  active: boolean;
  roles: string[];
}

export interface SubjectMarksProgressItem {
  classId: number;
  className: string;
  formLevel: number;
  subjectId: number;
  subjectName: string;
  exerciseAssessmentsCount: number;
  exerciseMarksEntered: number;
  exerciseMarksExpected: number;
  exerciseCompletionPct: number;
  endOfTermAssessmentsCount: number;
  endOfTermMarksEntered: number;
  endOfTermMarksExpected: number;
  endOfTermCompletionPct: number;
  overallCompletionPct: number;
}

export interface MarksProgressResponse {
  termId: number | null;
  termName: string;
  academicYearName: string;
  totalClasses: number;
  totalStaff: number;
  activeStudents: number;
  overallCompletionPct: number;
  exerciseCompletionPct: number;
  endOfTermCompletionPct: number;
  exerciseAssessmentsTotal: number;
  endOfTermAssessmentsTotal: number;
  breakdown: SubjectMarksProgressItem[];
}

// ------------------------------------------------------------------ School Head Home & Drill-Downs

export interface WeightedProgressComponent {
  key: string;
  label: string;
  scorePct: number;
  weightPct: number;
  sourceLabel: string;
  readOnly: boolean;
}

export interface ClassProgressBarItem {
  classId: number;
  className: string;
  shortLabel: string;
  formLevel: number;
  progressPct: number;
}

export interface FormProgressGroup {
  formLevel: number;
  formLabel: string;
  classes: ClassProgressBarItem[];
}

export interface AttendanceSummaryCount {
  present: number;
  absent: number;
  total: number;
}

export interface HeadNotificationItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  timestamp: string;
}

export interface HeadDashboardResponse {
  termName: string;
  academicYearName: string;
  schoolProgressPct: number;
  progressComponents: WeightedProgressComponent[];
  staffCount: number;
  studentCount: number;
  studentAttendanceToday: AttendanceSummaryCount;
  staffAttendanceToday: AttendanceSummaryCount;
  formProgressGroups: FormProgressGroup[];
  notifications: HeadNotificationItem[];
}

export type StaffEmploymentType = 'PERMANENT' | 'CONTRACT' | 'STUDENT_TEACHER';

export type StaffLifecycleStatus =
  | 'ACTIVE'
  | 'ON_LEAVE'
  | 'TRANSFERRED'
  | 'RESIGNED'
  | 'RETIRED'
  | 'COMPLETED';

export type StudentLifecycleStatus =
  | 'ACTIVE'
  | 'TRANSFERRED_OUT'
  | 'GRADUATED'
  | 'WITHDRAWN';

export interface StaffDirectoryItem {
  userId: number;
  ecNumber: string;
  fullName: string;
  username: string;
  email: string;
  department: string;
  subjects: string[];
  assignedClasses: string[];
  roles: string[];
  performancePct: number;
  workAttendancePct: number;
  active: boolean;
  employmentType: StaffEmploymentType;
  status: StaffLifecycleStatus;
  endDate: string | null;
  institution: string | null;
  mentorStaffId: number | null;
  mentorStaffName: string | null;
}

export interface StudentDirectoryItem {
  studentId: number;
  enrollmentId: number | null;
  studentCode: string;
  fullName: string;
  className: string;
  formLevel: number;
  performancePct: number;
  attendancePct: number;
  status: StudentLifecycleStatus | string;
  transferSchool: string | null;
  effectiveDate: string | null;
}

export interface DirectoryResponse {
  staff: StaffDirectoryItem[];
  students: StudentDirectoryItem[];
}

export interface AttendancePersonItem {
  id: number;
  code: string;
  fullName: string;
  subtitle: string;
  status: string;
  checkInMethod: string;
  checkInTime: string;
}

export interface RecentAttendanceAction {
  id: string;
  actorName: string;
  actionText: string;
  timestamp: string;
  method: string;
}

export interface AttendanceTodayResponse {
  date: string;
  schoolLatitude: number;
  schoolLongitude: number;
  geofenceRadiusMeters: number;
  studentSummary: AttendanceSummaryCount;
  staffSummary: AttendanceSummaryCount;
  presentStudents: AttendancePersonItem[];
  absentStudents: AttendancePersonItem[];
  presentStaff: AttendancePersonItem[];
  absentStaff: AttendancePersonItem[];
  recentActions: RecentAttendanceAction[];
}

export interface CreateHeadStudentRequest {
  firstName: string;
  lastName: string;
  gender?: string;
  classId?: number;
}

export interface CreateHeadStaffRequest {
  fullName: string;
  ecNumber?: string;
  department?: string;
  specialization?: string;
  role?: string;
  employmentType?: StaffEmploymentType;
  institution?: string;
  endDate?: string;
  mentorStaffId?: number;
}

export interface UpdateStaffStatusRequest {
  status: StaffLifecycleStatus;
  endDate?: string;
  handoverToUserId?: number;
}

export interface UpdateStudentStatusRequest {
  status: StudentLifecycleStatus;
  transferSchool?: string;
  effectiveDate?: string;
}

// ------------------------------------------------------------------ Deputy Head Dashboard

export interface ClassRegisterStatusItem {
  classId: number;
  className: string;
  markedToday: boolean;
  presentCount: number;
  absentCount: number;
  teacherName: string;
}

export interface AttentionQueueItem {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  actionLabel: string;
}

export interface DeputyDashboardResponse {
  termName: string;
  academicYearName: string;
  registersMarkedCount: number;
  totalClassesCount: number;
  registerCompletionPct: number;
  classRegisterStatuses: ClassRegisterStatusItem[];
  staffAttendanceToday: AttendanceSummaryCount;
  studentAttendanceToday: AttendanceSummaryCount;
  attentionItems: AttentionQueueItem[];
  formProgressGroups: FormProgressGroup[];
  notifications: HeadNotificationItem[];
}
