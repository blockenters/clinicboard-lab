// 요구: docs/요구_예약변경.md — 환자의 당일 변경 금지(직원은 허용). 규칙 함수만 직접 부른다.
import { describe, expect, it } from 'vitest'
import { AppError } from '../src/common/errors'
import { checkReschedule, type RescheduleInput } from '../src/rules/reschedule'
import { NOW } from './helpers'

const hours = { open: '09:00', close: '18:00', lunchStart: '13:00', lunchEnd: '14:00' }
const TODAY = '2027-03-08' // NOW의 날짜(월)

/** 진료일이 오늘(오후 3시)인 예약 */
const todayAppt = { doctorId: 'D1', date: TODAY, time: '15:00', status: '예약됨' }

function input(change: Partial<RescheduleInput> = {}): RescheduleInput {
  return {
    appointment: todayAppt,
    target: { doctorId: 'D1', date: TODAY, time: '16:00' },
    now: NOW,
    hours,
    slotTaken: false,
    actor: '환자',
    ...change,
  }
}

/** 던진 오류를 돌려준다. 던지지 않으면 실패한다. */
function errorOf(fn: () => void): AppError {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(AppError)
    return e as AppError
  }
  throw new Error('오류가 나야 하는데 옮겨졌습니다.')
}

describe('당일 변경 규칙', () => {
  it('[시나리오1] 환자는 진료일이 오늘인 예약을 같은 날 다른 시간으로 옮기지 못한다', () => {
    const err = errorOf(() => checkReschedule(input()))
    expect(err.code).toBe('SAME_DAY_CHANGE')
    expect(err.status).toBe(422)
  })

  it('[시나리오1] 환자는 진료일이 오늘인 예약을 다른 날로 옮기지도 못한다', () => {
    const err = errorOf(() => checkReschedule(input({ target: { doctorId: 'D1', date: '2027-03-09', time: '15:00' } })))
    expect(err.code).toBe('SAME_DAY_CHANGE')
    expect(err.status).toBe(422)
  })

  it('[시나리오1 경계] 환자는 진료일이 내일인 예약은 옮길 수 있다', () => {
    checkReschedule(
      input({
        appointment: { doctorId: 'D1', date: '2027-03-09', time: '10:00', status: '예약됨' },
        target: { doctorId: 'D1', date: '2027-03-09', time: '15:00' },
      }),
    )
  })

  it('[시나리오2] 직원은 진료일이 오늘인 예약을 옮길 수 있다', () => {
    checkReschedule(input({ actor: '직원' }))
    checkReschedule(input({ actor: '직원', target: { doctorId: 'D1', date: '2027-03-09', time: '15:00' } }))
  })

  it('[시나리오6] 취소된 예약은 환자든 직원이든 NOT_ACTIVE로 막힌다(당일 검사보다 먼저)', () => {
    const cancelled = { ...todayAppt, status: '취소' }
    for (const actor of ['환자', '직원'] as const) {
      const err = errorOf(() => checkReschedule(input({ actor, appointment: cancelled })))
      expect(err.code).toBe('NOT_ACTIVE')
    }
  })
})
