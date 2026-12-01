// 프론트엔드와 백엔드가 주고받는 요청·응답의 형식.
// 백엔드는 이 형식으로 요청을 검사하고, 프론트엔드는 이 형식의 타입으로 응답을 읽는다.
import { z } from 'zod'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '날짜는 YYYY-MM-DD 형식입니다.')
const time = z.string().regex(/^\d{2}:\d{2}$/, '시간은 HH:MM 형식입니다.')

export const AppointmentStatus = z.enum(['예약됨', '진료완료', '취소', '미방문'])

/** 예약 한 건. 전화번호는 가운데 자리를 가린 값이다. */
export const Appointment = z.object({
  id: z.string(),
  clinicId: z.string(),
  patientId: z.string(),
  patientName: z.string(),
  patientPhone: z.string(),
  doctorId: z.string(),
  doctorName: z.string(),
  date,
  time,
  status: AppointmentStatus,
})
export type Appointment = z.infer<typeof Appointment>

/**
 * 예전 예약 변경 요청(사유 없음).
 * @deprecated 컨트롤러를 StaffRescheduleRequest·PatientRescheduleRequest로 바꾼 뒤 지운다.
 */
export const RescheduleRequest = z.object({
  doctorId: z.string().optional(),
  date,
  time,
})
export type RescheduleRequest = z.infer<typeof RescheduleRequest>

/** 환자가 고를 수 있는 변경 사유 */
export const PatientRescheduleReason = z.enum(['개인 일정', '증상 변화', '기타'])
export type PatientRescheduleReason = z.infer<typeof PatientRescheduleReason>

/** 직원이 고를 수 있는 변경 사유 */
export const StaffRescheduleReason = z.enum(['환자 전화 요청', '의사 일정', '기타'])
export type StaffRescheduleReason = z.infer<typeof StaffRescheduleReason>

/** 이력에 남는 사유(환자·직원 사유를 합친 것) */
export const RescheduleReason = z.enum(['개인 일정', '증상 변화', '환자 전화 요청', '의사 일정', '기타'])
export type RescheduleReason = z.infer<typeof RescheduleReason>

/** '기타'를 골랐을 때 직접 쓰는 사유의 최대 글자 수 */
export const REASON_TEXT_MAX = 100

/** '기타'면 직접 쓴 사유가 공백이 아니어야 하고 REASON_TEXT_MAX자를 넘으면 안 된다. */
function checkReasonText(v: { reason: string; reasonText?: string }, ctx: z.RefinementCtx) {
  if (v.reason !== '기타') return
  const text = v.reasonText ?? ''
  if (text.trim() === '') {
    ctx.addIssue({ code: 'custom', path: ['reasonText'], message: '사유를 적어 주세요.' })
  } else if (text.length > REASON_TEXT_MAX) {
    ctx.addIssue({ code: 'custom', path: ['reasonText'], message: `사유는 ${REASON_TEXT_MAX}자까지 적을 수 있습니다.` })
  }
}

/** 직원의 예약 변경 요청. 사유는 반드시 고른다. */
export const StaffRescheduleRequest = z
  .object({
    doctorId: z.string().optional(),
    date,
    time,
    reason: StaffRescheduleReason,
    reasonText: z.string().optional(),
  })
  .superRefine(checkReasonText)
export type StaffRescheduleRequest = z.infer<typeof StaffRescheduleRequest>

/** 환자의 예약 변경 요청. 환자는 의사를 바꾸지 못하고, 환자용 사유만 고른다. */
export const PatientRescheduleRequest = z
  .object({
    date,
    time,
    reason: PatientRescheduleReason,
    reasonText: z.string().optional(),
  })
  .superRefine(checkReasonText)
export type PatientRescheduleRequest = z.infer<typeof PatientRescheduleRequest>

/** 예약 변경 규칙에 걸렸을 때의 오류 code (HTTP 422) */
export const RescheduleErrorCode = z.enum([
  'NOT_ACTIVE',
  'SAME_SLOT',
  'CLOSED_DAY',
  'NOT_ON_SLOT',
  'OUT_OF_HOURS',
  'PAST_TIME',
  'TOO_FAR',
  'SLOT_TAKEN',
  /** 환자가 진료일이 오늘인 예약을 옮기려 함 */
  'SAME_DAY_CHANGE',
])
export type RescheduleErrorCode = z.infer<typeof RescheduleErrorCode>

/** 예약 변경 이력 한 줄. 사유가 생기기 전의 이력은 reason·reasonText가 null이다. */
export const AppointmentChange = z.object({
  id: z.number(),
  fromDate: date,
  fromTime: time,
  toDate: date,
  toTime: time,
  actorType: z.enum(['환자', '직원']),
  actorName: z.string(),
  at: z.string(),
  reason: RescheduleReason.nullable(),
  reasonText: z.string().nullable(),
})
export type AppointmentChange = z.infer<typeof AppointmentChange>

/** 직원 예약 상세 응답 */
export const StaffAppointmentDetail = z.object({
  appointment: Appointment,
  changes: z.array(AppointmentChange),
})
export type StaffAppointmentDetail = z.infer<typeof StaffAppointmentDetail>

/** 요청을 처리하지 못했을 때의 응답. code로 구분하고 message를 화면에 보여 준다. */
export const ErrorResponse = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
  }),
})
export type ErrorResponse = z.infer<typeof ErrorResponse>

export const StaffLoginRequest = z.object({
  email: z.string().min(1),
  password: z.string().min(1),
})
export type StaffLoginRequest = z.infer<typeof StaffLoginRequest>

/** 환자 본인 확인 요청 */
export const PatientVerifyRequest = z.object({
  name: z.string().min(1),
  birth: z.string().regex(/^\d{6}$/, '생년월일은 숫자 6자리입니다.'),
  phoneLast4: z.string().regex(/^\d{4}$/, '전화번호 뒤 4자리를 넣어 주세요.'),
})
export type PatientVerifyRequest = z.infer<typeof PatientVerifyRequest>

export const Clinic = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  phone: z.string(),
  open: time,
  close: time,
  lunchStart: time,
  lunchEnd: time,
})
export type Clinic = z.infer<typeof Clinic>

export const Doctor = z.object({ id: z.string(), name: z.string(), specialty: z.string() })
export type Doctor = z.infer<typeof Doctor>

export const Patient = z.object({
  id: z.string(),
  name: z.string(),
  birthDate: date,
  phone: z.string(),
})
export type Patient = z.infer<typeof Patient>
