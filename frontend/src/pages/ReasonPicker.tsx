import { REASON_TEXT_MAX } from '@clinicboard/contracts'
import { messages } from '../copy/messages.ts'

/** 변경 사유를 목록에서 고른다. '기타'면 사유를 직접 쓴다. 목록과 글자 수 한도는 계약에서 가져온다. */
export default function ReasonPicker<R extends string>({
  options, reason, text, onReason, onText,
}: {
  options: readonly R[]
  reason: NoInfer<R> | ''
  text: string
  onReason: (reason: NoInfer<R> | '') => void
  onText: (text: string) => void
}) {
  const textMissing = reason === '기타' && text.trim() === ''
  return (
    <>
      <label>{messages.reason.label}
        <select value={reason} onChange={(e) => onReason(e.target.value as R | '')}>
          <option value="">{messages.reason.placeholder}</option>
          {options.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </label>
      {reason === '기타' && (
        <label>{messages.reason.textLabel}
          <input type="text" value={text} maxLength={REASON_TEXT_MAX} onChange={(e) => onText(e.target.value)} />
          <span className="hint">
            {textMissing ? messages.reason.textRequired : messages.reason.textCount(text.length, REASON_TEXT_MAX)}
          </span>
        </label>
      )}
    </>
  )
}
