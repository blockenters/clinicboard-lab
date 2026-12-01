// 요구: docs/요구_예약변경.md — 변경 사유 필수, 환자의 당일 변경 금지, 사유 이력.
// 환자 경로와 직원 경로를 각각 HTTP로 부른다. 서버의 "오늘"은 2027-03-08이다(common/clock.ts).
import { StaffAppointmentDetail } from '@clinicboard/contracts'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import type { Db } from '../src/database/db'
import { testApp } from './helpers'

const TODAY = '2027-03-08'

/** 진료일이 오늘인 환자하나(P1)의 예약 A9를 넣는다. */
function addTodayAppointment(db: Db) {
  db.prepare("INSERT INTO appointments (id, clinic_id, patient_id, doctor_id, date, time, status) VALUES ('A9','C1','P1','D1',?,'15:00','예약됨')").run(TODAY)
}

async function staffAgent() {
  const { app, db } = await testApp()
  addTodayAppointment(db)
  const agent = request.agent(app)
  await agent.post('/api/staff/login').send({ email: 'desk@alpha.example', password: 'pw' }).expect(200)
  return { agent, db, app }
}

async function patientAgent() {
  const { app, db } = await testApp()
  addTodayAppointment(db)
  const agent = request.agent(app)
  await agent.post('/api/clinics/alpha/verify').send({ name: '환자하나', birth: '900514', phoneLast4: '2222' }).expect(200)
  const staff = request.agent(app)
  await staff.post('/api/staff/login').send({ email: 'desk@alpha.example', password: 'pw' }).expect(200)
  return { agent, staff, db }
}

function timeOf(db: Db, id: string) {
  return db.prepare('SELECT date, time FROM appointments WHERE id = ?').get(id) as { date: string; time: string }
}

describe('[시나리오1·8] 환자의 당일 변경', () => {
  it('[시나리오1] 환자가 진료일이 오늘인 예약을 같은 날 다른 시간으로 옮기면 422 SAME_DAY_CHANGE', async () => {
    const { agent, db } = await patientAgent()
    const res = await agent
      .post('/api/patient/appointments/A9/reschedule')
      .send({ date: TODAY, time: '16:00', reason: '개인 일정' })
      .expect(422)
    expect(res.body.error.code).toBe('SAME_DAY_CHANGE')
    expect(timeOf(db, 'A9')).toEqual({ date: TODAY, time: '15:00' })
  })

  it('[시나리오1] 환자가 진료일이 오늘인 예약을 다른 날로 옮겨도 422 SAME_DAY_CHANGE', async () => {
    const { agent, db } = await patientAgent()
    const res = await agent
      .post('/api/patient/appointments/A9/reschedule')
      .send({ date: '2027-03-09', time: '15:00', reason: '개인 일정' })
      .expect(422)
    expect(res.body.error.code).toBe('SAME_DAY_CHANGE')
    expect(timeOf(db, 'A9')).toEqual({ date: TODAY, time: '15:00' })
  })
})

describe('[시나리오2] 직원의 당일 변경', () => {
  it('[시나리오2] 직원은 진료일이 오늘인 예약을 옮기고, 사유가 이력에 남는다', async () => {
    const { agent } = await staffAgent()
    await agent
      .post('/api/staff/appointments/A9/reschedule')
      .send({ date: '2027-03-09', time: '15:00', reason: '환자 전화 요청' })
      .expect(200)
    const detail = await agent.get('/api/staff/appointments/A9').expect(200)
    expect(detail.body.changes).toHaveLength(1)
    expect(detail.body.changes[0]).toMatchObject({ actorType: '직원', reason: '환자 전화 요청', reasonText: null })
  })
})

describe('[시나리오3·4·5] 사유 검사', () => {
  it('[시나리오3] 직원이 사유 없이 옮기면 400 BAD_REQUEST이고 예약은 그대로다', async () => {
    const { agent, db } = await staffAgent()
    const res = await agent.post('/api/staff/appointments/A1/reschedule').send({ date: '2027-03-11', time: '15:00' }).expect(400)
    expect(res.body.error.code).toBe('BAD_REQUEST')
    expect(timeOf(db, 'A1')).toEqual({ date: '2027-03-10', time: '10:00' })
  })

  it('[시나리오3] 환자가 사유 없이 옮기면 400 BAD_REQUEST이고 예약은 그대로다', async () => {
    const { agent, db } = await patientAgent()
    const res = await agent.post('/api/patient/appointments/A1/reschedule').send({ date: '2027-03-11', time: '15:00' }).expect(400)
    expect(res.body.error.code).toBe('BAD_REQUEST')
    expect(timeOf(db, 'A1')).toEqual({ date: '2027-03-10', time: '10:00' })
  })

  it("[시나리오4] 환자가 '기타'를 고르고 공백만 쓰면 400 BAD_REQUEST", async () => {
    const { agent } = await patientAgent()
    const res = await agent
      .post('/api/patient/appointments/A1/reschedule')
      .send({ date: '2027-03-11', time: '15:00', reason: '기타', reasonText: '   ' })
      .expect(400)
    expect(res.body.error.code).toBe('BAD_REQUEST')
  })

  it("[시나리오4] 직원이 '기타'를 고르고 공백만 쓰면 400 BAD_REQUEST", async () => {
    const { agent } = await staffAgent()
    await agent
      .post('/api/staff/appointments/A1/reschedule')
      .send({ date: '2027-03-11', time: '15:00', reason: '기타', reasonText: ' \t ' })
      .expect(400)
  })

  it("[시나리오4] '기타' 사유 100자는 옮겨지고 그대로 이력에 남는다", async () => {
    const { agent } = await staffAgent()
    const text = '가'.repeat(100)
    await agent
      .post('/api/staff/appointments/A1/reschedule')
      .send({ date: '2027-03-11', time: '15:00', reason: '기타', reasonText: text })
      .expect(200)
    const detail = await agent.get('/api/staff/appointments/A1').expect(200)
    expect(detail.body.changes[0]).toMatchObject({ reason: '기타', reasonText: text })
  })

  it("[시나리오4] '기타' 사유 101자는 400 BAD_REQUEST이고 예약은 그대로다", async () => {
    const { agent, db } = await patientAgent()
    await agent
      .post('/api/patient/appointments/A1/reschedule')
      .send({ date: '2027-03-11', time: '15:00', reason: '기타', reasonText: '가'.repeat(101) })
      .expect(400)
    expect(timeOf(db, 'A1')).toEqual({ date: '2027-03-10', time: '10:00' })
  })

  it('[시나리오5] 환자가 직원용 사유(의사 일정)를 고르면 400 BAD_REQUEST이고 예약은 그대로다', async () => {
    const { agent, db } = await patientAgent()
    const res = await agent
      .post('/api/patient/appointments/A1/reschedule')
      .send({ date: '2027-03-11', time: '15:00', reason: '의사 일정' })
      .expect(400)
    expect(res.body.error.code).toBe('BAD_REQUEST')
    expect(timeOf(db, 'A1')).toEqual({ date: '2027-03-10', time: '10:00' })
  })
})

describe('[시나리오6] 취소된 예약', () => {
  it('[시나리오6] 직원이 사유를 넣어도 취소된 예약은 422 NOT_ACTIVE', async () => {
    const { agent, db } = await staffAgent()
    db.prepare("UPDATE appointments SET status = '취소' WHERE id = 'A1'").run()
    const res = await agent
      .post('/api/staff/appointments/A1/reschedule')
      .send({ date: '2027-03-11', time: '15:00', reason: '환자 전화 요청' })
      .expect(422)
    expect(res.body.error.code).toBe('NOT_ACTIVE')
  })

  it('[시나리오6] 환자가 사유를 넣어도 취소된 예약은 422 NOT_ACTIVE', async () => {
    const { agent, db } = await patientAgent()
    db.prepare("UPDATE appointments SET status = '취소' WHERE id = 'A1'").run()
    const res = await agent
      .post('/api/patient/appointments/A1/reschedule')
      .send({ date: '2027-03-11', time: '15:00', reason: '개인 일정' })
      .expect(422)
    expect(res.body.error.code).toBe('NOT_ACTIVE')
  })
})

describe('[시나리오7] 변경 이력의 사유', () => {
  it('[시나리오7] 환자가 옮긴 사유가 직원 상세의 변경 이력에 보인다', async () => {
    const { agent, staff } = await patientAgent()
    await agent
      .post('/api/patient/appointments/A1/reschedule')
      .send({ date: '2027-03-11', time: '15:00', reason: '기타', reasonText: '출장' })
      .expect(200)
    const detail = await staff.get('/api/staff/appointments/A1').expect(200)
    expect(detail.body.changes[0]).toMatchObject({ actorType: '환자', reason: '기타', reasonText: '출장' })
  })

  it('[시나리오7] 사유가 없는 예전 이력은 reason·reasonText가 null로 온다', async () => {
    const { agent, db } = await staffAgent()
    // 사유가 생기기 전에 남은 이력(사유 열을 채우지 않음)
    db.prepare(`
      INSERT INTO appointment_changes
        (appointment_id, from_doctor_id, from_date, from_time, to_doctor_id, to_date, to_time, actor_type, actor_id, at)
      VALUES ('A1','D1','2027-03-09','10:00','D1','2027-03-10','10:00','직원','S1','2027-03-05 10:00:00')`).run()
    const detail = await agent.get('/api/staff/appointments/A1').expect(200)
    expect(detail.body.changes).toHaveLength(1)
    expect(detail.body.changes[0].reason).toBeNull()
    expect(detail.body.changes[0].reasonText).toBeNull()
  })

  it('[시나리오7 계약] 직원 상세 응답이 StaffAppointmentDetail 스키마에 맞는다', async () => {
    const { agent } = await staffAgent()
    await agent
      .post('/api/staff/appointments/A1/reschedule')
      .send({ date: '2027-03-11', time: '15:00', reason: '의사 일정' })
      .expect(200)
    const detail = await agent.get('/api/staff/appointments/A1').expect(200)
    const parsed = StaffAppointmentDetail.safeParse(detail.body)
    expect(parsed.error?.issues ?? []).toEqual([])
  })
})
