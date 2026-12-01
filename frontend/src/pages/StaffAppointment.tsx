import {
  StaffRescheduleReason,
  StaffRescheduleRequest,
  type StaffAppointmentDetail,
} from '@clinicboard/contracts'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, post, useLoad } from '../api.ts'
import { errorMessage, messages } from '../copy/messages.ts'
import { changeReasonLabel, kdate, kdateLong, STATUS_CLASS } from '../format.ts'
import ReasonPicker from './ReasonPicker.tsx'
import SlotPicker from './SlotPicker.tsx'
import { useStaff } from './StaffLayout.tsx'

export default function StaffAppointment() {
  const { id } = useParams()
  const { doctors } = useStaff()
  const { data, reload } = useLoad<StaffAppointmentDetail>(`/api/staff/appointments/${id}`)
  const [doctorId, setDoctorId] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [reason, setReason] = useState<StaffRescheduleReason | ''>('')
  const [reasonText, setReasonText] = useState('')
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const a = data?.appointment
  const pickedDoctor = doctorId || a?.doctorId || ''
  const { data: slots, reload: reloadSlots } = useLoad<string[]>(a && date ? `/api/staff/slots?doctorId=${pickedDoctor}&date=${date}` : null)
  if (!data || !a) return null

  // 보낼 요청을 계약으로 미리 검사한다. 직원은 당일 예약도 옮길 수 있다. 최종 판단은 서버가 한다.
  const request = StaffRescheduleRequest.safeParse({
    doctorId: pickedDoctor,
    date,
    time,
    reason: reason || undefined,
    reasonText: reason === '기타' ? reasonText : undefined,
  })

  async function submit() {
    if (!request.success) return
    try {
      await post(`/api/staff/appointments/${id}/reschedule`, request.data satisfies StaffRescheduleRequest)
      setNotice({ kind: 'ok', text: messages.staff.rescheduled })
      setTime('')
      setReason('')
      setReasonText('')
      reload()
      reloadSlots()
    } catch (err) {
      const e = err as ApiError
      setNotice({ kind: 'error', text: errorMessage(e.code, e.message) })
    }
  }

  return (
    <>
      <div className="toolbar">
        <Link className="btn ghost" to={`/staff?date=${a.date}`}>예약 현황으로</Link>
        <h1>예약 {a.id}</h1>
      </div>
      {notice && <p className={'alert ' + notice.kind} role="status">{notice.text}</p>}
      <div className="cols">
        <section className="panel">
          <h2>예약 내용</h2>
          <dl className="kv">
            <dt>환자</dt><dd><b>{a.patientName}</b> <span className="num">{a.patientId}</span></dd>
            <dt>연락처</dt><dd className="num">{a.patientPhone}</dd>
            <dt>진료일시</dt><dd><b>{kdateLong(a.date)} <span className="num">{a.time}</span></b></dd>
            <dt>의사</dt><dd>{a.doctorName}</dd>
            <dt>상태</dt><dd><span className={'tag ' + STATUS_CLASS[a.status]}>{a.status}</span></dd>
          </dl>
          <h2>변경 이력 {data.changes.length}건</h2>
          {data.changes.length > 0 && (
            <table className="grid">
              <thead><tr><th>변경한 때</th><th>전</th><th>후</th><th>처리</th><th>사유</th></tr></thead>
              <tbody>
                {data.changes.map((c) => (
                  <tr key={c.id}>
                    <td className="num">{c.at.slice(0, 16)}</td>
                    <td>{kdate(c.fromDate)} <span className="num">{c.fromTime}</span></td>
                    <td>{kdate(c.toDate)} <span className="num">{c.toTime}</span></td>
                    <td>{c.actorType} {c.actorName}</td>
                    <td className={c.reason === null ? 'muted' : undefined}>{changeReasonLabel(c)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="panel">
          <h2>예약 변경</h2>
          {a.status !== '예약됨' ? (
            <p className="muted">{messages.staff.notActive}</p>
          ) : (
            <>
              <div className="row">
                <label>의사
                  <select value={pickedDoctor} onChange={(e) => { setDoctorId(e.target.value); setTime('') }}>
                    {doctors.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.specialty})</option>)}
                  </select>
                </label>
                <label>날짜
                  <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setTime('') }} />
                </label>
              </div>
              {!date && <p className="muted">{messages.staff.pickSlot}</p>}
              {date && slots && slots.length === 0 && <p className="muted">{messages.staff.noSlots}</p>}
              {date && slots && slots.length > 0 && <SlotPicker slots={slots} value={time} onPick={setTime} />}
              <div className="reason">
                <ReasonPicker
                  options={StaffRescheduleReason.options}
                  reason={reason}
                  text={reasonText}
                  onReason={setReason}
                  onText={setReasonText}
                />
              </div>
              <button className="btn" type="button" disabled={!request.success} onClick={submit}>
                {time ? `${kdate(date)} ${time}으로 변경` : '변경'}
              </button>
            </>
          )}
        </section>
      </div>
    </>
  )
}
