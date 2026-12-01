---
name: reschedule-change
description: 예약 변경 규칙이나 예약 변경 화면을 고칠 때 쓰는 절차. "예약 변경", "당일 변경", "변경 사유", "변경 이력", "reschedule", "예약 옮기기"가 나오는 요청, 또는 checkReschedule·PatientChange·StaffAppointment를 고치는 작업에 쓴다.
---

# 예약 변경 작업 절차

## 1. 실패 시나리오부터 적는다 (코드 수정 전)

- 요구 문서(`docs/요구_*.md`)를 읽고 시나리오를 표로 적는다: `시나리오 | 주체(환자/직원) | 기대 결과(허용 또는 오류 code·HTTP 상태)`.
- 막혀야 하는 경우와 허용돼야 하는 경우를 함께 적는다. 특히 경계값(자정·당일·마감 직전)과 환자/직원 차이를 빠뜨리지 않는다.
- 업무 정책이 정해지지 않았으면 **멈추고 묻는다**: 누가 무엇을 할 수 있는지, 입력 형식(길이·필수 여부·선택지), 기준 시각, 예외 대상 등.
- 구현 세부는 스스로 정하고 보고에 적는다: 오류 검사 순서, 오류 code 이름, 내부 함수 구조 등.

## 2. 이 순서로 고친다

1. `contracts/src/index.ts` — 요청 스키마, 응답·이력(`AppointmentChange`) 형식, 새 오류 code. 고친 뒤 `npm run build -w contracts`.
2. 규칙 테스트 `backend/tests/reschedule.test.ts` — 시나리오마다 하나씩. `toThrow()`만 쓰지 말고 오류 `code`까지 확인한다. 돌려서 **실패하는 것을 본다.**
3. 규칙 `backend/src/rules/reschedule.ts` — 주체(환자/직원) 같은 새 판단 재료는 `RescheduleInput`에 인자로 추가한다. 기존 검사 순서를 바꿨다면 보고에 적는다.
4. 서비스 `appointments.service.ts`의 `reschedule` — 새 인자를 계산해 넘기고, 이력에 남길 값이 생기면 같은 트랜잭션의 `appointment_changes` INSERT에 넣는다(DB 스키마가 바뀌면 `database/db.ts`와 `npm run db:reset`).
5. 컨트롤러 — `staff.controller.ts`와 `patient.controller.ts` **둘 다** 확인한다. 주체 정보는 요청 본문이 아니라 세션에서 정한다. API 테스트(`backend/tests/api.test.ts`)에 환자·직원 경로를 각각 추가한다.
6. 문구 `frontend/src/copy/messages.ts` — 새 오류 code마다 `errorMessage` 항목과 `messages.test.ts`.
7. 화면 — `PatientChange.tsx`(환자), `StaffAppointment.tsx`(직원), 공용 `SlotPicker.tsx`. 화면 검사는 편의용이므로 백엔드와 다른 결과를 내지 않게 한다.

## 3. 마무리 확인

`npm test`, `npm run typecheck -w backend`, `npm run build -w frontend`를 모두 돌리고 결과를 기록한다.

## 4. 보고 (한국어)

- **바꾼 동작**: 환자/직원별로 전과 후가 어떻게 다른지.
- **시나리오별 테스트**: 1단계 표의 각 행 → 테스트 이름(파일 포함). 테스트가 없는 행은 이유를 적는다.
- **스스로 정한 구현 세부**: 검사 순서, code 이름 등.
- **확인하지 못한 것**: 브라우저에서 직접 보지 않은 화면, 돌리지 못한 명령, 답을 기다리는 정책 질문.
