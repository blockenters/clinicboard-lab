import {
  PatientRescheduleReason,
  PatientRescheduleRequest,
  type Appointment,
} from '@clinicboard/contracts'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError, post, useLoad } from '../api.ts'
import { errorMessage, messages } from '../copy/messages.ts'
import { kdate, kdateLong } from '../format.ts'
import { useClinic } from './PatientLayout.tsx'
import ReasonPicker from './ReasonPicker.tsx'
import SlotPicker from './SlotPicker.tsx'

interface Me { today: string }

export default function PatientChange() {
  const clinic = useClinic()
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: a, error: loadError } = useLoad<Appointment>(`/api/patient/appointments/${id}`)
  const { data: me } = useLoad<Me>('/api/patient/me')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [reason, setReason] = useState<PatientRescheduleReason | ''>('')
  const [reasonText, setReasonText] = useState('')
  const [error, setError] = useState<ApiError | null>(null)
  const { data: slots } = useLoad<string[]>(a && date ? `/api/patient/slots?doctorId=${a.doctorId}&date=${date}` : null)

  useEffect(() => {
    if (loadError?.status === 401) navigate(`/c/${clinic.slug}`, { replace: true })
  }, [loadError, navigate, clinic.slug])

  // 보낼 요청을 계약으로 미리 검사한다. 화면 검사는 편의이고 최종 판단은 서버가 한다.
  const request = PatientRescheduleRequest.safeParse({
    date,
    time,
    reason: reason || undefined,
    reasonText: reason === '기타' ? reasonText : undefined,
  })

  async function submit() {
    if (!request.success) return
    try {
      await post(`/api/patient/appointments/${id}/reschedule`, request.data satisfies PatientRescheduleRequest)
      navigate(`/c/${clinic.slug}/my`, { state: { notice: messages.patient.rescheduled } })
    } catch (err) {
      setError(err as ApiError)
    }
  }

  if (loadError && loadError.status !== 401) {
    return <div className="card"><p className="alert error">{errorMessage(loadError.code, loadError.message)}</p></div>
  }
  if (!a || !me) return null
  // 진료일이 오늘이면 환자는 바꾸지 못한다. 화면은 미리 막아 줄 뿐이고, 서버도 SAME_DAY_CHANGE로 막는다.
  // 화면을 연 뒤 날짜가 바뀌어 서버가 막은 경우도 같은 안내를 보여 준다.
  const sameDay = a.date === me.today || error?.code === 'SAME_DAY_CHANGE'
  return (
    <div className="card wide">
      <h1>예약 시간 변경</h1>
      <dl className="kv">
        <dt>지금 예약</dt><dd><b>{kdateLong(a.date)} <span className="num">{a.time}</span></b></dd>
        <dt>의사</dt><dd>{a.doctorName} 선생님</dd>
      </dl>
      {sameDay ? (
        <>
          <p className="alert error" role="alert">
            {errorMessage('SAME_DAY_CHANGE', '')} <span className="num">{messages.patient.clinicPhone(clinic.phone)}</span>
          </p>
          <div className="actions">
            <Link to={`/c/${clinic.slug}/my`}>{messages.patient.backToList}</Link>
          </div>
        </>
      ) : (
        <>
          {error && (
            <p className="alert error" role="alert">
              {errorMessage(error.code, error.message)} {messages.patient.callClinic(clinic.phone)}
            </p>
          )}
          <label>옮길 날짜
            <input type="date" value={date} onChange={(e) => { setDate(e.target.value); setTime('') }} />
          </label>
          {!date && <p className="muted">{messages.patient.pickDate}</p>}
          {date && slots && slots.length === 0 && <p className="muted">{messages.patient.noSlots}</p>}
          {date && slots && slots.length > 0 && <SlotPicker slots={slots} value={time} onPick={setTime} />}
          <ReasonPicker
            options={PatientRescheduleReason.options}
            reason={reason}
            text={reasonText}
            onReason={setReason}
            onText={setReasonText}
          />
          <div className="actions">
            <button className="btn" type="button" disabled={!request.success} onClick={submit}>
              {time ? `${kdate(date)} ${time}으로 변경` : '변경'}
            </button>
            <Link to={`/c/${clinic.slug}/my`}>바꾸지 않고 돌아가기</Link>
          </div>
        </>
      )}
    </div>
  )
}
