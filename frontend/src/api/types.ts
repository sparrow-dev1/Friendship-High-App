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
  leadershipTitle?: string | null;
  roles: string[];
  schoolId?: number | null;
  schoolName?: string | null;
  schoolPrimaryColor?: string | null;
  schoolLatitude?: number | null;
  schoolLongitude?: number | null;
  geofenceRadiusMeters?: number | null;
  studentIds?: number[];
}

export interface UserProfileResponse {
  id: number;
  username: string;
  email: string;
  fullName: string;
  leadershipTitle?: string | null;
  roles: string[];
  permissions: string[];
  schoolId?: number | null;
  schoolName?: string | null;
  schoolPrimaryColor?: string | null;
  schoolLatitude?: number | null;
  schoolLongitude?: number | null;
  geofenceRadiusMeters?: number | null;
  studentIds?: number[];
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
  /** Optional native Web File/Blob object from DocumentPicker/ImagePicker */
  file?: Blob;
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
  lateMarksCount?: number;
  passRateTargetPct?: number;
  attendanceTargetPct?: number;
  exerciseTargetPct?: number;
  metricClassBreakdowns?: Record<string, ClassProgressBarItem[]>;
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
  phoneNumber?: string | null;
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
  classId: number;
  studentId?: string;
  gender?: string;
  parentFirstName?: string;
  parentLastName?: string;
  parentName?: string;
  parentPhone: string;
}

export interface NextStudentIdResponse {
  classId: number;
  className: string;
  formLevel: number;
  classInitial: string;
  schoolInitials: string;
  nextSequence: number;
  studentId: string;
}

export interface StaffPerformanceItem {
  userId: number;
  fullName: string;
  roleLabel: string;
  department: string;
  classesAndSubjects: string[];
  passRatePct: number;
  exercisesSubmittedPct: number;
  overdueMarksCount: number;
  attendancePct: number;
  overallScorePct: number;
  underperforming: boolean;
  attentionFlags: string[];
  lastRemindedAt: string | null;
}

export interface SendStaffReminderRequest {
  category?: string;
  subject: string;
  message: string;
}

export interface StaffReminderResponse {
  id: number;
  recipientUserId: number;
  recipientName: string;
  category: string;
  subject: string;
  message: string;
  sentByName: string;
  createdAt: string;
}

export interface ManagedTermItem {
  id: number;
  academicYearId: number;
  academicYearName: string;
  name: string;
  startDate: string;
  endDate: string;
  current: boolean;
  locked: boolean;
}

export interface CreateManagedTermRequest {
  name: string;
  startDate: string;
  endDate: string;
  current: boolean;
}

export interface SchoolTargetItem {
  id: number | null;
  classId: number | null;
  className: string;
  passRateTargetPct: number;
  attendanceTargetPct: number;
  exerciseTargetPct: number;
}

export interface SchoolTargetsOverviewResponse {
  schoolDefault: SchoolTargetItem;
  classTargets: SchoolTargetItem[];
}

export interface UpsertSchoolTargetRequest {
  classId?: number | null;
  passRateTargetPct: number;
  attendanceTargetPct: number;
  exerciseTargetPct: number;
}

export interface LateMarksFollowUpItem {
  id: string;
  classId: number;
  className: string;
  subjectId: number;
  subjectName: string;
  teacherUserId: number | null;
  teacherName: string;
  issueType: string;
  title: string;
  detail: string;
  enteredCount: number;
  expectedCount: number;
}

export interface HeadSchoolProfileResponse {
  schoolId: number;
  schoolName: string;
  initials: string;
  registrationNumber: string | null;
  location: string | null;
  primaryColor: string;
  geofenceRadiusMeters: number;
  activeTermId: number | null;
  activeTermName: string;
  activeTermStartDate: string | null;
  activeTermEndDate: string | null;
  activeTermLocked: boolean;
}

export interface UpdateHeadSchoolProfileRequest {
  initials?: string;
  location?: string;
}

export interface CreateHeadStaffRequest {
  fullName: string;
  phoneNumber: string;
  ecNumber?: string;
  department?: string;
  specialization?: string;
  role?: string;
  leadershipTitle?: 'SENIOR_MASTER' | 'SENIOR_WOMAN';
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

// ------------------------------------------------------------------ Senior Master (V10)

export type ProgressPeriod = 'WEEKLY' | 'MONTHLY' | 'TERMLY';

export interface UpsertExerciseTargetRequest {
  classId: number;
  subjectId: number;
  weeklyTarget: number;
  monthlyTarget?: number;
  termlyTarget?: number;
}

export interface ExerciseTargetResponse {
  id: number;
  termId: number;
  termName: string;
  classId: number;
  className: string;
  formLevel: number;
  subjectId: number;
  subjectName: string;
  weeklyTarget: number;
  monthlyTarget: number;
  termlyTarget: number;
  updatedAt: string;
}

export interface UpsertTimetableSlotRequest {
  classId: number;
  subjectId: number;
  secondarySubjectId?: number | null;
  teacherId?: number;
  dayOfWeek: string;
  periodId?: number | null;
  periodNumber: number;
  room?: string;
}

export interface TimetableSlotResponse {
  id: number;
  termId: number;
  classId: number;
  className: string;
  formLevel: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  secondarySubjectId: number | null;
  secondarySubjectName: string | null;
  displayCode: string;
  teacherId: number | null;
  teacherName: string;
  dayOfWeek: string;
  periodId?: number | null;
  periodLabel?: string;
  periodNumber: number;
  startTime: string;
  endTime: string;
  room: string | null;
}

export type SchoolPeriodType = 'LESSON' | 'BREAK' | 'LUNCH' | 'ASSEMBLY' | 'FREE';

export interface SchoolPeriodItem {
  id: number;
  schoolId: number;
  label: string;
  startTime: string;
  endTime: string;
  periodType: SchoolPeriodType;
  sortOrder: number;
  lessonNumber: number | null;
}

export interface SchoolPeriodInput {
  id?: number;
  label: string;
  startTime: string;
  endTime: string;
  periodType: SchoolPeriodType;
  sortOrder?: number;
}

export interface UpsertSchoolPeriodsRequest {
  id?: number;
  label?: string;
  startTime?: string;
  endTime?: string;
  periodType?: SchoolPeriodType;
  sortOrder?: number;
  replaceExisting?: boolean;
  periods?: SchoolPeriodInput[];
}

export interface GenerateSchoolPeriodsRequest {
  startTime: string;
  endTime: string;
  lessonDurationMinutes: number;
  assemblyStart?: string;
  assemblyDurationMinutes?: number;
  breakStart?: string;
  breakDurationMinutes?: number;
  lunchStart?: string;
  lunchDurationMinutes?: number;
  replaceExisting?: boolean;
}

export interface TimetablePreviewRow {
  rowIndex: number;
  dayOfWeek: string;
  rawPeriod: string | null;
  rawStartTime: string | null;
  rawEndTime: string | null;
  rawClass: string | null;
  rawSubject: string | null;
  rawTeacher: string | null;
  matchedPeriodId: number | null;
  matchedPeriodLabel: string | null;
  matchedPeriodNumber: number | null;
  startTime: string | null;
  endTime: string | null;
  matchedClassId: number | null;
  matchedClassName: string | null;
  matchedSubjectId: number | null;
  matchedSubjectName: string | null;
  matchedTeacherId: number | null;
  matchedTeacherName: string | null;
  room: string | null;
  status: 'READY' | 'NEEDS_REVIEW';
  warning: string | null;
}

export interface TimetableParsePreviewResponse {
  fileName: string;
  totalRows: number;
  readyCount: number;
  needsReviewCount: number;
  warnings: string[];
  rows: TimetablePreviewRow[];
}

export interface BulkConfirmTimetableRow {
  dayOfWeek: string;
  periodId: number;
  classId: number;
  subjectId: number;
  secondarySubjectId?: number | null;
  teacherId?: number | null;
  room?: string | null;
}

export interface BulkConfirmTimetableRequest {
  replaceExisting: boolean;
  rows: BulkConfirmTimetableRow[];
}

export interface BulkConfirmTimetableResponse {
  savedCount: number;
  message: string;
}

export interface ExerciseProgressItem {
  targetId: number;
  classId: number;
  className: string;
  formLevel: number;
  subjectId: number;
  subjectName: string;
  teacherUserId?: number | null;
  teacherName: string;
  actualLogged: number;
  targetCount: number;
  progressPct: number;
  behindTarget: boolean;
}

export interface ExerciseProgressResponse {
  period: ProgressPeriod;
  termName: string;
  academicYearName: string;
  overallProgressPct: number;
  targetsCount: number;
  activeClassesCount: number;
  behindTargetCount: number;
  items: ExerciseProgressItem[];
  formProgressGroups: FormProgressGroup[];
}

export interface TeacherOptionItem {
  userId: number;
  fullName: string;
  department: string;
}

// ------------------------------------------------------------------ Teacher & H.O.D. (V12)

export interface DepartmentItem {
  id: number;
  code: string;
  name: string;
  hodUserId?: number | null;
  hodName?: string | null;
}

export interface AssignHodRequest {
  departmentId: number;
  isHod: boolean;
}

export interface AssignHodResponse {
  staffUserId: number;
  fullName: string;
  departmentId: number;
  departmentName: string;
  isHod: boolean;
}

export interface TeacherLessonItem {
  slotId: number;
  classId: number;
  className: string;
  formLevel: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  displayCode: string;
  dayOfWeek: string;
  periodNumber: number;
  startTime: string;
  endTime: string;
  room: string | null;
  registerMarkedToday: boolean;
}

export interface NextDueItem {
  type: 'REGISTER' | 'EXERCISE' | string;
  title: string;
  subtitle: string;
  classId: number;
  subjectId: number;
}

export interface TeacherClassSummary {
  classId: number;
  className: string;
  formLevel: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  studentCount: number;
  registerMarkedToday: boolean;
  exercisesLoggedWeek: number;
  exercisesTargetWeek: number;
}

export interface HomeroomClassItem {
  classId: number;
  className: string;
  formLevel: number;
  studentCount: number;
  registerMarkedToday: boolean;
}

export interface AssignedSubjectItem {
  classId: number;
  className: string;
  formLevel: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  studentCount: number;
  exercisesLoggedWeek: number;
  exercisesTargetWeek: number;
}

export interface TeacherMyClassesResponse {
  homeroomClasses: HomeroomClassItem[];
  assignedSubjects: AssignedSubjectItem[];
}

export interface AppNotificationItem {
  id: number;
  title: string;
  message: string;
  type: 'REMINDER' | 'LATE_MARKS' | 'REGISTER_ALERT' | 'ATTENDANCE_ALERT' | 'SYSTEM' | string;
  senderName: string;
  createdAt: string;
}

export interface UnreadNotificationsResponse {
  unreadCount: number;
  notifications: AppNotificationItem[];
}

export interface ParentSubjectResultItem {
  subjectId: number;
  subjectName: string;
  assessmentName: string;
  assessmentType: string;
  score: number;
  maxScore: number;
  percentage: number;
  grade: string;
  teacherComment: string | null;
}

export interface ParentChildSummary {
  studentId: number;
  fullName: string;
  admissionNumber: string;
  className: string;
  termName: string;
  attendancePct: number;
  presentDays: number;
  absentDays: number;
  passRatePct: number;
  exercisesPct: number;
  behaviourPct: number;
  termResults: ParentSubjectResultItem[];
}

export interface ParentDashboardResponse {
  parentName: string;
  phoneNumber: string | null;
  schoolName: string;
  children: ParentChildSummary[];
}

export interface TeacherTodayResponse {
  teacherUserId: number;
  staffName: string;
  isHod: boolean;
  departmentId: number | null;
  departmentName: string | null;
  todayDayOfWeek: string;
  isWeekend: boolean;
  currentPeriodNumber: number | null;
  currentLesson: TeacherLessonItem | null;
  nextLesson: TeacherLessonItem | null;
  minutesUntilNext: number | null;
  todayLessons: TeacherLessonItem[];
  weeklySlots: TeacherLessonItem[];
  registersMarkedToday: number;
  totalAssignedClasses: number;
  exercisesLoggedThisWeek: number;
  exercisesTargetThisWeek: number;
  assignedClasses: TeacherClassSummary[];
  nextDue: NextDueItem[];
}

export interface ClassStudentRow {
  enrollmentId: number;
  studentId: number;
  admissionNumber: string;
  fullName: string;
  todayAttendanceStatus: string | null;
}

export interface SaveRegisterRequest {
  classId: number;
  attendanceDate?: string;
  entries: Array<{
    enrollmentId: number;
    status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
    remarks?: string;
  }>;
}

export interface SaveRegisterResponse {
  classId: number;
  className: string;
  attendanceDate: string;
  totalSaved: number;
  presentCount: number;
  absentCount: number;
}

export interface LogExerciseRequest {
  classId: number;
  subjectId: number;
  title: string;
  maxScore?: number;
  classComment?: string;
  studentComments?: Array<{
    enrollmentId: number;
    score?: number;
    comment?: string;
  }>;
}

export interface LogExerciseResponse {
  assessmentId: number;
  title: string;
  className: string;
  subjectName: string;
  commentsSaved: number;
  weeklyActual: number;
  weeklyTarget: number;
  weeklyProgressPct: number;
}

export interface RecordMarksRequest {
  classId: number;
  subjectId: number;
  assessmentName: string;
  assessmentType?: 'COURSEWORK' | 'MID_TERM' | 'END_OF_TERM_PAPER' | 'PRACTICAL';
  maxScore: number;
  weightPercentage?: number;
  marks: Array<{
    enrollmentId: number;
    rawScore?: number;
    absent: boolean;
    teacherComment?: string;
  }>;
}

export interface RecordMarksResponse {
  assessmentId: number;
  assessmentName: string;
  className: string;
  subjectName: string;
  marksSaved: number;
  status: string;
}

export interface HodTeacherProgressItem {
  teacherUserId: number;
  fullName: string;
  employeeNumber: string;
  assignedClassesCount: number;
  registersMarkedToday: number;
  marksAssessmentsSubmitted: number;
  exercisesLoggedWeek: number;
  exercisesTargetWeek: number;
  exerciseProgressPct: number;
  needsReminder: boolean;
}

export interface HodAssessmentReviewItem {
  assessmentId: number;
  name: string;
  className: string;
  subjectName: string;
  teacherName: string;
  assessmentType: string;
  status: string;
  marksCount: number;
  createdAt: string;
}

export interface DepartmentReportResponse {
  id: number;
  departmentId: number;
  departmentName: string;
  termName: string;
  submittedByName: string;
  title: string;
  summary: string;
  recommendations: string | null;
  status: string;
  createdAt: string;
}

export interface CreateDepartmentReportRequest {
  title: string;
  summary: string;
  recommendations?: string;
}

export interface HodDepartmentOverviewResponse {
  departmentId: number;
  departmentName: string;
  termName: string;
  teachersCount: number;
  deptRegistersMarkedToday: number;
  deptTotalClasses: number;
  deptRegisterCompletionPct: number;
  deptMarksSubmittedCount: number;
  deptExerciseProgressPct: number;
  teachers: HodTeacherProgressItem[];
  pendingAssessments: HodAssessmentReviewItem[];
  recentReports: DepartmentReportResponse[];
}

// ------------------------------------------------------------------ Student / Parent & Paynow (V13)

export type PaynowMethod =
  | 'ECOCASH'
  | 'ONEMONEY'
  | 'INNBUCKS'
  | 'ZIMSWITCH'
  | 'VISA_MASTERCARD';

export interface CurrencyFeeSummary {
  currency: 'USD' | 'ZiG' | string;
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
}

export interface SubjectPerformanceItem {
  subjectCode: string;
  subjectName: string;
  averagePct: number;
  grade: string;
}

export interface PaymentReceiptItem {
  reference: string;
  receiptNumber: string | null;
  currency: 'USD' | 'ZiG' | string;
  amount: number;
  paymentMethod: string;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | string;
  paynowReference: string | null;
  timestamp: string | null;
}

export interface StudentOverviewResponse {
  studentId: number | null;
  admissionNumber: string;
  studentFullName: string;
  className: string;
  termName: string;
  termAveragePct: number;
  attendancePct: number;
  presentDays: number;
  totalDays: number;
  usdFees: CurrencyFeeSummary;
  zigFees: CurrencyFeeSummary;
  subjectMarks: SubjectPerformanceItem[];
  recentReceipts: PaymentReceiptItem[];
}

export interface PaynowInitiateRequest {
  studentFullName: string;
  studentId: string;
  className: string;
  currency: 'USD' | 'ZiG';
  amount: number;
  phoneOrEmail: string;
  method: PaynowMethod;
}

export interface PaynowInitiateResponse {
  reference: string;
  status: string;
  currency: string;
  amount: number;
  method: string;
  redirectUrl: string | null;
  pollUrl: string | null;
  sandboxMode: boolean;
  instructions: string;
}

export interface PaynowStatusResponse {
  reference: string;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED' | string;
  currency: string;
  amount: number;
  method: string;
  studentFullName: string;
  studentCode: string;
  className: string;
  paynowReference: string | null;
  receiptNumber: string | null;
  paidAt: string | null;
  createdAt: string | null;
}

// ------------------------------------------------------------------ Teacher Marks Embedded AI

export interface OcrMatchedRow {
  enrollmentId: number | null;
  extractedName: string;
  matchedStudentName: string | null;
  score: number | null;
  absent: boolean;
  matched: boolean;
}

export interface OcrScanResponse {
  classId: number;
  className: string;
  totalExtracted: number;
  matchedCount: number;
  aiPowered: boolean;
  message: string;
  rows: OcrMatchedRow[];
}

export interface DraftCommentRequest {
  studentId: number;
  classId: number;
  subjectId: number;
  score?: number;
  maxScore?: number;
  exercisesLogged?: number;
  exercisesTarget?: number;
  attendancePct?: number;
}

export interface DraftCommentResponse {
  studentName: string;
  subjectName: string;
  comment: string;
  aiPowered: boolean;
}

export interface AnalyzeClassRequest {
  classId: number;
  subjectId: number;
  assessmentName?: string;
  maxScore?: number;
  entries?: Array<{
    studentName: string;
    score?: number;
    absent: boolean;
  }>;
}

export interface AtRiskLearnerItem {
  studentName: string;
  scorePct: number;
}

export interface AnalyzeClassResponse {
  className: string;
  subjectName: string;
  gradedCount: number;
  passRatePct: number;
  averagePct: number;
  belowFiftyLearners: AtRiskLearnerItem[];
  exercisesLoggedWeek: number;
  exercisesTargetWeek: number;
  exerciseGapNote: string;
  summary: string;
  aiPowered: boolean;
}

// ------------------------------------------------------------------ Accountant (V14)

export interface CurrencyCollectionToday {
  currency: 'USD' | 'ZiG' | string;
  totalCollected: number;
  paymentCount: number;
}

export interface RecentAccountantPaymentItem {
  paymentId: number;
  receiptId: number | null;
  receiptNumber: string | null;
  studentId: number;
  admissionNumber: string;
  studentFullName: string;
  className: string;
  currency: 'USD' | 'ZiG' | string;
  amount: number;
  paymentMethod: string;
  reference: string | null;
  timestamp: string | null;
}

export interface AccountantNotificationItem {
  id: number;
  title: string;
  message: string;
  receiptNumber: string | null;
  currency: string | null;
  amount: number | null;
  createdAt: string | null;
}

export interface AccountantOverviewResponse {
  staffName: string;
  termName: string;
  usdToday: CurrencyCollectionToday;
  zigToday: CurrencyCollectionToday;
  clearedStudentsCount: number;
  owingStudentsCount: number;
  newPayments: RecentAccountantPaymentItem[];
  notifications: AccountantNotificationItem[];
}

export interface StudentLedgerRow {
  enrollmentId: number;
  studentId: number;
  admissionNumber: string;
  studentFullName: string;
  className: string;
  guardianName: string | null;
  guardianPhone: string | null;
  usdBilled: number;
  usdPaid: number;
  usdDue: number;
  zigBilled: number;
  zigPaid: number;
  zigDue: number;
  isCleared: boolean;
  lastReceiptId: number | null;
  lastReceiptNumber: string | null;
  lastPaymentMethod: string | null;
  lastPaymentReference: string | null;
  lastPaymentCurrency: string | null;
  lastPaymentAmount: number | null;
  lastPaymentDate: string | null;
}

export interface ManualPaymentRequest {
  enrollmentId: number;
  currency: 'USD' | 'ZiG';
  amount: number;
  paymentMethod: 'BANK_DEPOSIT' | 'ZIPIT' | 'ECOCASH' | 'POS_SWIPE';
  bankName?: string;
  reference?: string;
  depositDate?: string;
  notes?: string;
}

export interface ReceiptPopResponse {
  receiptId: number;
  receiptNumber: string;
  schoolName: string;
  termName: string;
  studentFullName: string;
  admissionNumber: string;
  className: string;
  currency: string;
  amount: number;
  paymentMethod: string;
  bankName: string | null;
  reference: string | null;
  issuedByName: string;
  issuedAt: string | null;
  notes: string | null;
}


// ------------------------------------------------------------------ Multi-Tenant Super Admin & Support Issues (V16–V18)

export type SchoolType = 'PRIMARY' | 'HIGH_SCHOOL';
export type SchoolStatus = 'ACTIVE' | 'TRIAL' | 'INACTIVE';
export type TicketPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export interface SupportRequestItem {
  id: number;
  schoolId?: number | null;
  schoolName?: string | null;
  userId: number | null;
  requestType: 'PASSWORD_RESET' | 'SUPPORT_ISSUE' | string;
  requesterIdentifier: string;
  requesterName: string | null;
  category: string;
  priority?: TicketPriority | string;
  subject: string;
  description: string | null;
  status: 'OPEN' | 'RESOLVED' | string;
  resolutionNote: string | null;
  temporaryPassword?: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  createdAt: string | null;
}

export interface AdminDashboardSummaryResponse {
  adminName: string;
  activeSchools: number;
  trialSchools: number;
  inactiveSchools: number;
  totalSchools: number;
  pendingPasswordResets: number;
  openStaffIssues: number;
  resolvedTickets: number;
  totalActiveUsers: number;
  totalUsers: number;
  maintenanceMode: boolean;
  maintenanceBanner: string | null;
  recentOpenRequests: SupportRequestItem[];
}

export interface AdminOverviewResponse {
  adminName: string;
  activeSchools?: number;
  totalSchools?: number;
  openPasswordResets: number;
  openSupportIssues: number;
  resolvedTotal: number;
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  recentOpenRequests: SupportRequestItem[];
}

export interface SchoolSummaryItem {
  id: number;
  name: string;
  initials?: string;
  registrationNumber: string | null;
  schoolType: SchoolType | string;
  location: string | null;
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadiusMeters?: number;
  primaryColor?: string;
  status: SchoolStatus | string;
  maxUsers: number | null;
  headUserId: number | null;
  headName: string | null;
  headEmail: string | null;
  headPhone: string | null;
  headCount: number;
  staffCount: number;
  studentCount: number;
  activeUsers: number;
  totalUsers: number;
  openTickets: number;
  createdAt: string | null;
}

export interface RegisterSchoolRequest {
  name: string;
  initials: string;
  registrationNumber: string;
  schoolType: SchoolType;
  location?: string;
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadiusMeters?: number;
  primaryColor?: string;
  status: 'ACTIVE' | 'TRIAL';
  maxUsers?: number;
  headFullName: string;
  headEmail?: string;
  headPhone: string;
  headStaffId?: string;
}

export interface UpdateSchoolRequest {
  name?: string;
  initials?: string;
  schoolType?: SchoolType;
  location?: string;
  latitude?: number | null;
  longitude?: number | null;
  geofenceRadiusMeters?: number;
  primaryColor?: string;
  status?: SchoolStatus;
}

export interface TeacherCheckInRequest {
  latitude: number;
  longitude: number;
}

export interface TeacherCheckInResponse {
  checkedIn: boolean;
  checkinDate: string;
  checkedInAt: string | null;
  distanceMeters: number | null;
  geofenceRadiusMeters: number;
  geofenceConfigured: boolean;
  schoolLatitude: number | null;
  schoolLongitude: number | null;
  warning: string | null;
  message: string;
}

export interface HeadActivationCredentials {
  userId: number;
  fullName: string;
  username: string;
  email: string;
  phoneNumber: string | null;
  staffId: string;
  temporaryPassword: string;
}

export interface RegisterSchoolResponse {
  school: SchoolSummaryItem;
  headCredentials: HeadActivationCredentials;
}

export interface SchoolStaffMemberItem {
  userId: number;
  fullName: string;
  username: string;
  email: string;
  phoneNumber: string | null;
  staffId: string;
  department: string;
  roles: string[];
  primaryRole: string;
  active: boolean;
}

export interface SchoolStudentItem {
  studentId: number;
  admissionNumber: string;
  fullName: string;
  gender: string | null;
  className: string;
  status: string;
  guardianPhone: string | null;
}

export interface SchoolDetailResponse {
  school: SchoolSummaryItem;
  staff: SchoolStaffMemberItem[];
  students: SchoolStudentItem[];
}

export interface AdminCreateTicketRequest {
  schoolId: number;
  userId?: number;
  requesterIdentifier?: string;
  requesterName?: string;
  requestType?: 'PASSWORD_RESET' | 'SUPPORT_ISSUE';
  category?: string;
  priority?: TicketPriority;
  subject: string;
  description?: string;
}

export interface AdminResolveRequest {
  newPassword?: string;
  resolutionNote?: string;
}

export interface PlatformStatusResponse {
  apiStatus: string;
  databaseStatus: string;
  paynowConfigured: boolean;
  geminiConfigured: boolean;
  maintenanceMode: boolean;
  maintenanceBanner: string | null;
  defaultGeofenceRadiusMeters?: number;
  defaultPrimaryColor?: string;
  activeSchools: number;
  totalSchools: number;
  serverTime: string;
}

export interface UpdatePlatformSettingsRequest {
  maintenanceMode?: boolean;
  maintenanceBanner?: string;
  defaultGeofenceRadiusMeters?: number;
  defaultPrimaryColor?: string;
}

export interface ChangeAdminPasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface AdminUserItem {
  id: number;
  schoolId?: number | null;
  schoolName?: string | null;
  fullName: string;
  username: string;
  phoneNumber: string | null;
  email: string;
  roles: string[];
  active: boolean;
}

export interface CreateSupportIssueRequest {
  category?: string;
  subject: string;
  description?: string;
}

export interface ResolvePasswordResetRequest {
  newPassword: string;
  resolutionNote?: string;
}

export interface AdminUpdateUserRequest {
  phoneNumber?: string;
  active?: boolean;
  role?: string;
}


// ------------------------------------------------------------------ Senior Master Upload & Unified Class Management (V17)

export interface ParsedTimetableEntry {
  classId: number | null;
  className: string;
  subjectId: number | null;
  subjectName: string;
  secondarySubjectId: number | null;
  secondarySubjectName: string | null;
  teacherId: number | null;
  teacherName: string;
  dayOfWeek: string;
  periodNumber: number;
  room: string | null;
  matched: boolean;
  warning: string | null;
}

export interface TimetableUploadPreviewResponse {
  fileName: string;
  parsedCount: number;
  matchedCount: number;
  warnings: string[];
  entries: ParsedTimetableEntry[];
}

export interface PublishTimetableRequest {
  replaceExisting: boolean;
  entries: UpsertTimetableSlotRequest[];
}

export interface PublishTimetableResponse {
  publishedCount: number;
  skippedCount: number;
  warnings: string[];
}

export interface ClassSubjectTeacherItem {
  allocationId: number;
  subjectId: number;
  subjectCode: string;
  subjectName: string;
  teacherUserId: number;
  teacherProfileId: number;
  teacherName: string;
}

export interface ManagedClassItem {
  id: number;
  formLevel: number;
  streamName: string;
  displayName: string;
  capacity: number;
  active: boolean;
  classTeacherId: number | null;
  classTeacherName: string | null;
  subjectTeachers: ClassSubjectTeacherItem[];
  targetsCount: number;
}

export interface UpsertClassRequest {
  formLevel: number;
  streamName: string;
  displayName?: string;
  capacity?: number;
  classTeacherId?: number | null;
  active?: boolean;
}

export interface AssignSubjectTeacherRequest {
  subjectId: number;
  teacherUserId: number;
}
