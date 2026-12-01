// 계약 테스트(프론트엔드): 화면이 보낼 예약 변경 요청과 받을 변경 이력이 계약 스키마에 맞는지 본다.
// 사유 목록과 글자 수 한도는 화면이 따로 정하지 않고 계약에서 가져온다.
import {
  AppointmentChange,
  PatientRescheduleReason,
  PatientRescheduleRequest,
  REASON_TEXT_MAX,
  StaffAppointmentDetail,
  StaffRescheduleReason,
  StaffRescheduleRequest,
} from '@clinicboard/contracts'
import { describe, expect, it } from 'vitest'

const slot = { date: '2027-03-11', time: '15:00' }

describe('계약: 사유 목록과 한도', () => {
  it('환자 사유는 개인 일정, 증상 변화, 기타', () => {
    expect(PatientRescheduleReason.options).toEqual(['개인 일정', '증상 변화', '기타'])
  })

  it('직원 사유는 환자 전화 요청, 의사 일정, 기타', () => {
    expect(StaffRescheduleReason.options).toEqual(['환자 전화 요청', '의사 일정', '기타'])
  })

  it('직접 쓰는 사유는 100자까지', () => {
    expect(REASON_TEXT_MAX).toBe(100)
  })
})

describe('계약: 환자 화면이 보내는 요청', () => {
  it('[시나리오3] 사유가 없으면 거절된다', () => {
    expect(PatientRescheduleRequest.safeParse(slot).success).toBe(false)
  })

  it("[시나리오4] '기타'에 공백만 쓰면 거절, 100자는 통과, 101자는 거절", () => {
    expect(PatientRescheduleRequest.safeParse({ ...slot, reason: '기타', reasonText: '   ' }).success).toBe(false)
    expect(PatientRescheduleRequest.safeParse({ ...slot, reason: '기타', reasonText: '가'.repeat(100) }).success).toBe(true)
    expect(PatientRescheduleRequest.safeParse({ ...slot, reason: '기타', reasonText: '가'.repeat(101) }).success).toBe(false)
  })

  it('[시나리오5] 직원용 사유(의사 일정)는 거절된다', () => {
    expect(PatientRescheduleRequest.safeParse({ ...slot, reason: '의사 일정' }).success).toBe(false)
  })

  it('환자 요청에는 의사를 넣지 않는다', () => {
    const parsed = PatientRescheduleRequest.parse({ ...slot, doctorId: 'D9', reason: '개인 일정' })
    expect(parsed).not.toHaveProperty('doctorId')
  })
})

describe('계약: 직원 화면이 보내는 요청', () => {
  it('[시나리오3] 사유가 없으면 거절된다', () => {
    expect(StaffRescheduleRequest.safeParse({ ...slot, doctorId: 'D1' }).success).toBe(false)
  })

  it('[시나리오4] 직원도 같은 글자 수 규칙을 따른다', () => {
    expect(StaffRescheduleRequest.safeParse({ ...slot, reason: '기타', reasonText: ' ' }).success).toBe(false)
    expect(StaffRescheduleRequest.safeParse({ ...slot, reason: '기타', reasonText: '가'.repeat(100) }).success).toBe(true)
    expect(StaffRescheduleRequest.safeParse({ ...slot, reason: '기타', reasonText: '가'.repeat(101) }).success).toBe(false)
  })

  it('직원은 직원용 사유로 의사를 바꿔 옮길 수 있다', () => {
    expect(StaffRescheduleRequest.safeParse({ ...slot, doctorId: 'D1', reason: '의사 일정' }).success).toBe(true)
  })
})

describe('계약: 직원 화면이 받는 변경 이력', () => {
  const base = {
    id: 1, fromDate: '2027-03-10', fromTime: '10:00', toDate: '2027-03-11', toTime: '15:00',
    actorType: '환자', actorName: '환자하나', at: '2027-03-08 09:00:00',
  }

  it('[시나리오7] 사유가 있는 이력을 읽는다', () => {
    expect(AppointmentChange.parse({ ...base, reason: '기타', reasonText: '출장' })).toMatchObject({ reason: '기타', reasonText: '출장' })
  })

  it('[시나리오7] 사유가 없는 예전 이력은 null로 온다', () => {
    expect(AppointmentChange.safeParse({ ...base, reason: null, reasonText: null }).success).toBe(true)
  })

  it('[시나리오7] 사유 필드가 빠진 이력은 계약 위반이다', () => {
    expect(AppointmentChange.safeParse(base).success).toBe(false)
    expect(StaffAppointmentDetail.shape.changes.element).toBe(AppointmentChange)
  })
})
