// 요구: docs/요구_예약변경.md — 당일 변경 안내 문구, 사유 없는 이력 표시.
import { describe, expect, it } from 'vitest'
import { changeReasonLabel } from '../format.ts'
import { errorMessage, messages } from './messages.ts'

describe('[시나리오8] 당일 변경이 막혔을 때 환자 안내', () => {
  const text = errorMessage('SAME_DAY_CHANGE', '서버 문장')

  it('서버 문장이 아니라 정해 둔 문구를 쓴다', () => {
    expect(text).not.toBe('서버 문장')
  })

  it('무엇 때문에 안 되는지(진료 당일) 알려 준다', () => {
    expect(text).toMatch(/당일|오늘/)
  })

  it('어떻게 하면 되는지(의원에 전화) 알려 준다', () => {
    expect(text).toContain('전화')
  })

  it('의원 전화번호가 들어간 안내를 함께 만든다', () => {
    expect(messages.patient.callClinic('02-0000-0001')).toContain('02-0000-0001')
  })
})

describe('[시나리오7] 직원 화면 변경 이력의 사유 표시', () => {
  it('사유가 없는 예전 이력은 "기록 없음"', () => {
    expect(changeReasonLabel({ reason: null, reasonText: null })).toBe('기록 없음')
  })

  it('목록에서 고른 사유는 그대로 보여 준다', () => {
    expect(changeReasonLabel({ reason: '의사 일정', reasonText: null })).toBe('의사 일정')
  })

  it("'기타'는 직접 쓴 사유를 보여 준다", () => {
    expect(changeReasonLabel({ reason: '기타', reasonText: '출장' })).toContain('출장')
  })
})
