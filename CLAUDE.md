# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 개요

클리닉보드: 여러 병·의원이 함께 쓰는 예약 관리 서비스(실습용 가상 서비스). npm workspaces 모노레포로 `contracts`(공유 zod 스키마), `backend`(NestJS 11 + `node:sqlite`, Node 22.13 이상), `frontend`(React 19 + Vite)로 나뉜다. 주석·테스트 이름·사용자 문구·상태값은 모두 한국어다.

## 명령

```bash
npm run dev                         # contracts watch + API(:4000) + 웹(:5174, /api는 :4000으로 프록시)
npm run db:reset                    # 서버를 끈 뒤 실행. backend/var/clinicboard.db를 다시 만든다
npm test                            # contracts 빌드 → backend 테스트 → frontend 테스트
npm test -w backend -- -t '주말로는'  # 테스트 하나만 (파일 경로도 가능)
npm run typecheck -w backend
npm run build -w frontend           # tsc -b 타입 검사 포함
npm run mutation -w backend         # Stryker 변이 테스트
```

- backend·frontend는 contracts를 `dist/`에서 읽는다. contracts를 고친 뒤 테스트를 따로 돌릴 때는 먼저 `npm run build -w contracts`.
- 실습 계정: 직원 `desk@malgeunsup.example` / `clinic1234` (/staff), 환자 `정유나` / `900514` / `7731` (/c/malgeunsup).

## 팀 규칙

1. **업무 규칙은 `backend/src/rules/`에 순수 함수로 둔다.** 컨트롤러와 화면에는 두지 않는다. DB가 필요한 값(`slotTaken`, 진료 시간 등)과 `now`는 서비스가 계산해 인자로 넘긴다. 화면의 검사는 편의일 뿐이고 최종 판단은 백엔드가 한다.
   - 이유: 규칙이 한곳에 있어야 DB 없이 단위 테스트할 수 있고, 화면 검사는 언제든 우회될 수 있다.
2. **요청·응답 형식을 바꿀 때는 `contracts/`를 먼저 고친다.** zod 스키마와 `z.infer` 타입을 같은 이름으로 두고, 백엔드는 `new ZodPipe(스키마)`로 검사한다. 오류 `code` 문자열도 계약으로 다룬다.
   - 이유: 양쪽이 같은 스키마를 쓰므로 계약부터 고쳐야 어긋난 곳이 타입 오류로 드러난다.
3. **화면 문구는 `frontend/src/copy/messages.ts`에만 둔다.** 오류 문구는 서버 오류 코드로 `errorMessage`에서 찾는다(서버 `message`를 그대로 보여 주지 않는다).
   - 이유: 문구를 한곳에서 검토·수정하고, 서버 쪽 메시지가 바뀌어도 화면이 흔들리지 않게 하려고.
4. **기능을 바꿀 때는 실패하는 테스트를 먼저 쓴다.** 끝내기 전에 `npm test`, `npm run typecheck -w backend`, `npm run build -w frontend`가 통과하는지 확인한다.
   - 이유: 먼저 실패하는 것을 봐야 그 테스트가 변경을 실제로 검증한다고 믿을 수 있다.
5. **`data/seed/`는 읽지 않는다.** 데이터 모양은 `data/sample_masked.json`으로 본다. 테스트도 `data/` 대신 `helpers.ts`의 작은 시드를 쓴다.
   - 이유: 시드는 가리지 않은 자료로 취급하며, 모양 확인에는 가린 표본으로 충분하다.
6. **모든 조회는 의원(`clinicId`)으로 좁힌다.** `clinicId`는 요청 값이 아니라 항상 세션에서 가져온다. 환자는 `patientId`도 확인하고, 남의 예약이면 403이 아니라 `notFound`를 던진다. 화면에 나가는 전화번호는 `masking.ts`의 `maskPhone`을 거친다.
   - 이유: 여러 의원이 한 DB를 쓰므로 조건 하나만 빠져도 다른 의원 환자 정보가 새고, 403은 예약이 있다는 사실을 알려 준다.
7. **요구 문서에서 정하지 않은 것은 임의로 정하지 말고 먼저 묻는다.** (`docs/요구_예약변경.md`의 "아직 정하지 않은 것" 등)
   - 이유: 업무 정책은 의원이 정할 일이고, 추측으로 넣은 동작은 눈에 띄지 않은 채 굳어진다.
8. **보고와 커밋 메시지는 한국어로 쓴다.**
   - 이유: 팀 공용어이고, 코드 주석·문구와 같은 말로 맥락을 맞춘다.

## 아키텍처

**백엔드 요청 흐름**: 컨트롤러(`staff/`=`/api/staff`, `patient/`=`/api/clinics`·`/api/patient`) → `StaffGuard`/`PatientGuard`가 세션을 `req.session`에 넣음 → `@CurrentSession()` → `AppointmentsService` → `rules/` 순수 함수 → SQLite.

- **시각**: `common/clock.ts`의 `now()`만 쓴다(`new Date()` 금지). "오늘"은 2027-03-08(월) 09:00에서 시작해 서버 기동 후 흐른 만큼 간다(`CLINICBOARD_NOW`로 변경). 테스트는 `helpers.ts`의 `NOW`를 넘긴다.
- **예약 변경**: 트랜잭션 안에서 `appointments` UPDATE와 `appointment_changes`(변경 이력) INSERT를 함께 한다. DB에도 `one_per_slot` 부분 유니크 인덱스(`status = '예약됨'`)가 있다.
- **오류**: 업무 오류는 `AppError(status, code, message)`. 전역 `ErrorFilter`가 `{ error: { code, message } }`로 바꾼다(ZodError → 400 `BAD_REQUEST`).
- **세션**: 서버 메모리 `Map`(쿠키엔 무작위 ID만). 재시작하면 로그인이 풀리고, 만료는 없다.
- **DB**: 스키마는 `database/db.ts`에 문자열로 있고 마이그레이션이 없다. 스키마를 바꾸면 `npm run db:reset`.
- **프론트엔드**: 서버 호출은 모두 `src/api.ts`(`get`/`post`/`useLoad`)를 거친다.

## 테스트

- 백엔드는 Vitest + SWC(NestJS 데코레이터 메타데이터 때문). API 테스트는 `testApp()`이 메모리 SQLite에 의원 C1/C2 시드를 넣고 supertest로 부른다.
- 규칙은 `rules/`의 함수를 직접 부르는 단위 테스트로 검증한다. 프론트엔드 테스트는 `src/**/*.test.ts`로 소스 옆에 둔다.

## 문서

- `docs/요구_예약변경.md`: 진행 중인 요구(변경 사유 필수, 환자의 당일 변경 금지 — 직원은 허용).
- `docs/보안검토_점검표.md`: 보안 검토 기준. 비밀번호 평문 저장, 로그인 실패 제한·세션 만료 없음이 점검표 항목에 걸린다.
