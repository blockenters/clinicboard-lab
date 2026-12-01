// 계약 테스트(백엔드): 예약 변경 요청을 계약 스키마가 받아들이는지와 API가 받아들이는지가 같아야 한다.
// 같은 요청 본문을 스키마와 API에 각각 넣어 보고, 스키마가 거절하면 API도 400 BAD_REQUEST를 내는지 본다.
import { PatientRescheduleRequest, REASON_TEXT_MAX, StaffRescheduleRequest } from '@clinicboard/contracts'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { testApp } from './helpers'

const slot = { date: '2027-03-11', time: '15:00' }

interface Case {
  name: string
  body: Record<string, unknown>
  ok: boolean
}

const patientCases: Case[] = [
  { name: '[시나리오3] 사유 없음', body: { ...slot }, ok: false },
  { name: '개인 일정', body: { ...slot, reason: '개인 일정' }, ok: true },
  { name: '증상 변화', body: { ...slot, reason: '증상 변화' }, ok: true },
  { name: "[시나리오4] '기타'에 직접 쓴 사유 없음", body: { ...slot, reason: '기타' }, ok: false },
  { name: "[시나리오4] '기타'에 공백만", body: { ...slot, reason: '기타', reasonText: '   ' }, ok: false },
  { name: `[시나리오4] '기타' ${REASON_TEXT_MAX}자`, body: { ...slot, reason: '기타', reasonText: '가'.repeat(REASON_TEXT_MAX) }, ok: true },
  { name: `[시나리오4] '기타' ${REASON_TEXT_MAX + 1}자`, body: { ...slot, reason: '기타', reasonText: '가'.repeat(REASON_TEXT_MAX + 1) }, ok: false },
  { name: '[시나리오5] 직원용 사유 의사 일정', body: { ...slot, reason: '의사 일정' }, ok: false },
  { name: '[시나리오5] 직원용 사유 환자 전화 요청', body: { ...slot, reason: '환자 전화 요청' }, ok: false },
  { name: '목록에 없는 사유', body: { ...slot, reason: '그냥' }, ok: false },
]

const staffCases: Case[] = [
  { name: '[시나리오3] 사유 없음', body: { ...slot }, ok: false },
  { name: '환자 전화 요청', body: { ...slot, reason: '환자 전화 요청' }, ok: true },
  { name: '의사 일정', body: { ...slot, reason: '의사 일정' }, ok: true },
  { name: "[시나리오4] '기타'에 공백만", body: { ...slot, reason: '기타', reasonText: '  ' }, ok: false },
  { name: `[시나리오4] '기타' ${REASON_TEXT_MAX}자`, body: { ...slot, reason: '기타', reasonText: '가'.repeat(REASON_TEXT_MAX) }, ok: true },
  { name: `[시나리오4] '기타' ${REASON_TEXT_MAX + 1}자`, body: { ...slot, reason: '기타', reasonText: '가'.repeat(REASON_TEXT_MAX + 1) }, ok: false },
  { name: '환자용 사유 개인 일정', body: { ...slot, reason: '개인 일정' }, ok: false },
]

describe('계약: 환자 예약 변경 요청 (PatientRescheduleRequest ↔ POST /api/patient/appointments/:id/reschedule)', () => {
  it.each(patientCases)('$name', async ({ body, ok }) => {
    expect(PatientRescheduleRequest.safeParse(body).success).toBe(ok)

    const { app } = await testApp()
    const agent = request.agent(app)
    await agent.post('/api/clinics/alpha/verify').send({ name: '환자하나', birth: '900514', phoneLast4: '2222' }).expect(200)
    const res = await agent.post('/api/patient/appointments/A1/reschedule').send(body)
    if (ok) expect(res.status).toBe(200)
    else expect([res.status, res.body.error?.code]).toEqual([400, 'BAD_REQUEST'])
  })
})

describe('계약: 직원 예약 변경 요청 (StaffRescheduleRequest ↔ POST /api/staff/appointments/:id/reschedule)', () => {
  it.each(staffCases)('$name', async ({ body, ok }) => {
    expect(StaffRescheduleRequest.safeParse(body).success).toBe(ok)

    const { app } = await testApp()
    const agent = request.agent(app)
    await agent.post('/api/staff/login').send({ email: 'desk@alpha.example', password: 'pw' }).expect(200)
    const res = await agent.post('/api/staff/appointments/A1/reschedule').send(body)
    if (ok) expect(res.status).toBe(200)
    else expect([res.status, res.body.error?.code]).toEqual([400, 'BAD_REQUEST'])
  })
})
