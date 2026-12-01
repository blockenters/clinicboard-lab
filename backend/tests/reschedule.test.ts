import { describe, expect, it } from 'vitest'
import { AppError } from '../src/common/errors'
import { checkReschedule, daysBetween, inHours, isWeekend, toMinutes, type RescheduleInput } from '../src/rules/reschedule'
import { NOW } from './helpers'

const hours = { open: '09:00', close: '18:00', lunchStart: '13:00', lunchEnd: '14:00' }

function input(change: Partial<RescheduleInput> = {}): RescheduleInput {
  return {
    appointment: { doctorId: 'D1', date: '2027-03-10', time: '10:00', status: '예약됨' },
    target: { doctorId: 'D1', date: '2027-03-11', time: '15:00' },
    now: NOW,
    hours,
    slotTaken: false,
    ...change,
  }
}

/** 옮기기를 거절할 때 던진 오류를 돌려준다. 거절하지 않으면 테스트를 실패시킨다. */
function rejection(change: Partial<RescheduleInput>): AppError {
  try {
    checkReschedule(input(change))
  } catch (e) {
    expect(e).toBeInstanceOf(AppError)
    return e as AppError
  }
  throw new Error('거절해야 하는데 옮길 수 있다고 판단했다')
}

describe('예약 변경 규칙', () => {
  it('빈 시간으로 옮길 수 있다', () => {
    checkReschedule(input())
  })

  it('취소된 예약은 옮길 수 없다', () => {
    expect(() => checkReschedule(input({ appointment: { doctorId: 'D1', date: '2027-03-10', time: '10:00', status: '취소' } }))).toThrow()
  })

  it('같은 시간으로는 옮길 수 없다', () => {
    expect(() => checkReschedule(input({ target: { doctorId: 'D1', date: '2027-03-10', time: '10:00' } }))).toThrow()
  })

  it('주말로는 옮길 수 없다', () => {
    expect(() => checkReschedule(input({ target: { doctorId: 'D1', date: '2027-03-13', time: '15:00' } }))).toThrow()
  })

  it('30분 단위가 아니면 옮길 수 없다', () => {
    expect(() => checkReschedule(input({ target: { doctorId: 'D1', date: '2027-03-11', time: '15:10' } }))).toThrow()
  })

  it('진료 시간 밖으로는 옮길 수 없다', () => {
    expect(() => checkReschedule(input({ target: { doctorId: 'D1', date: '2027-03-11', time: '20:00' } }))).toThrow()
    expect(() => checkReschedule(input({ target: { doctorId: 'D1', date: '2027-03-11', time: '13:30' } }))).toThrow()
  })

  it('지난 시간으로는 옮길 수 없다', () => {
    expect(() => checkReschedule(input({ target: { doctorId: 'D1', date: '2027-03-01', time: '15:00' } }))).toThrow()
  })

  it('너무 먼 날짜로는 옮길 수 없다', () => {
    expect(() => checkReschedule(input({ target: { doctorId: 'D1', date: '2027-09-01', time: '15:00' } }))).toThrow()
  })

  it('이미 예약이 있는 시간으로는 옮길 수 없다', () => {
    expect(() => checkReschedule(input({ slotTaken: true }))).toThrow()
  })
})

describe('예약 변경 규칙: 같은 시간의 기준', () => {
  // 의사·날짜·시각이 모두 같을 때만 "같은 시간"이다. 하나라도 다르면 옮기는 것이다.
  it('같은 날 같은 시각이라도 다른 의사에게는 옮길 수 있다', () => {
    checkReschedule(input({ target: { doctorId: 'D2', date: '2027-03-10', time: '10:00' } }))
  })

  it('같은 의사의 같은 시각이라도 다른 날로는 옮길 수 있다', () => {
    checkReschedule(input({ target: { doctorId: 'D1', date: '2027-03-11', time: '10:00' } }))
  })

  it('같은 의사의 같은 날이라도 다른 시각으로는 옮길 수 있다', () => {
    checkReschedule(input({ target: { doctorId: 'D1', date: '2027-03-10', time: '15:00' } }))
  })
})

describe('예약 변경 규칙: 경계', () => {
  it('일요일로도 옮길 수 없다', () => {
    expect(rejection({ target: { doctorId: 'D1', date: '2027-03-14', time: '15:00' } }).code).toBe('CLOSED_DAY')
  })

  it('지금 이 시각으로는 옮길 수 없다', () => {
    // NOW는 2027-03-08 09:00이다. 바로 지금은 이미 지난 시간으로 본다.
    expect(rejection({ target: { doctorId: 'D1', date: '2027-03-08', time: '09:00' } }).code).toBe('PAST_TIME')
  })

  it('딱 60일 뒤까지는 옮길 수 있다', () => {
    // 2027-03-08(월) + 60일 = 2027-05-07(금)
    checkReschedule(input({ target: { doctorId: 'D1', date: '2027-05-07', time: '15:00' } }))
  })
})

describe('예약 변경 규칙: 거절 이유', () => {
  // 프론트엔드는 code로 거절 이유를 구분하고, message를 사용자에게 그대로 보여 준다.
  it.each<[string, Partial<RescheduleInput>, string, RegExp]>([
    ['취소된 예약', { appointment: { doctorId: 'D1', date: '2027-03-10', time: '10:00', status: '취소' } }, 'NOT_ACTIVE', /취소 상태/],
    ['같은 시간', { target: { doctorId: 'D1', date: '2027-03-10', time: '10:00' } }, 'SAME_SLOT', /같은 시간/],
    ['주말', { target: { doctorId: 'D1', date: '2027-03-13', time: '15:00' } }, 'CLOSED_DAY', /토요일과 일요일/],
    ['30분 단위가 아닌 시각', { target: { doctorId: 'D1', date: '2027-03-11', time: '15:10' } }, 'NOT_ON_SLOT', /30분 단위/],
    ['진료 시간 밖', { target: { doctorId: 'D1', date: '2027-03-11', time: '20:00' } }, 'OUT_OF_HOURS', /진료 시간이 아닙니다/],
    ['지난 시간', { target: { doctorId: 'D1', date: '2027-03-01', time: '15:00' } }, 'PAST_TIME', /지난 시간/],
    ['60일 넘게 먼 날짜', { target: { doctorId: 'D1', date: '2027-09-01', time: '15:00' } }, 'TOO_FAR', /60일 뒤까지/],
    ['이미 예약이 있는 시간', { slotTaken: true }, 'SLOT_TAKEN', /이미 다른 예약/],
  ])('%s(으)로 거절하면 구분 코드와 사용자에게 보여 줄 이유를 함께 알린다', (_, change, code, message) => {
    const error = rejection(change)
    expect(error.status).toBe(422)
    expect(error.code).toBe(code)
    expect(error.message).toMatch(message)
  })
})

describe('도우미', () => {
  it('시간을 분으로 바꾼다', () => {
    expect(toMinutes('09:30')).toBe(570)
  })

  it('주말을 알아낸다', () => {
    expect(isWeekend('2027-03-13')).toBe(true)
    expect(isWeekend('2027-03-10')).toBe(false)
  })

  it('날 수를 센다', () => {
    expect(daysBetween(NOW, new Date('2027-03-10T15:00:00'))).toBe(2)
  })

  it('진료 시간인지 본다', () => {
    expect(inHours('10:00', hours)).toBe(true)
    expect(inHours('22:00', hours)).toBe(false)
  })

  it('진료 시작 시각부터 진료 시간이다', () => {
    expect(inHours('09:00', hours)).toBe(true)
  })

  it('진료 시작 전은 진료 시간이 아니다', () => {
    expect(inHours('08:30', hours)).toBe(false)
  })

  it('진료 종료 시각은 진료 시간이 아니다', () => {
    expect(inHours('18:00', hours)).toBe(false)
  })

  it('점심시간 시작 시각부터 진료하지 않는다', () => {
    expect(inHours('13:00', hours)).toBe(false)
  })

  it('점심시간 끝나는 시각부터 다시 진료한다', () => {
    expect(inHours('14:00', hours)).toBe(true)
  })
})
