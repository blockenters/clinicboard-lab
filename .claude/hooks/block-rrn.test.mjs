// 실행: node --test .claude/hooks/block-rrn.test.mjs
// 훅 스크립트를 실제 훅처럼 따로 띄우고 stdin에 예시 입력을 넣어 결과를 확인한다.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./block-rrn.mjs', import.meta.url));

function runHook(prompt) {
  const input = JSON.stringify({
    session_id: 'test',
    transcript_path: '/dev/null',
    cwd: process.cwd(),
    hook_event_name: 'UserPromptSubmit',
    prompt,
  });
  const r = spawnSync(process.execPath, [SCRIPT], { input, encoding: 'utf8' });
  assert.equal(r.status, 0, `종료 코드가 0이어야 한다. stderr: ${r.stderr}`);
  return { stdout: r.stdout, result: r.stdout ? JSON.parse(r.stdout) : null };
}

const 막을_것 = [
  ['하이픈', '정유나 900514-1234567 예약 확인해 줘'],
  ['붙여 씀', '정유나 9005141234567 예약 확인해 줘'],
  ['공백', '정유나 900514 1234567 예약 확인해 줘'],
  ['하이픈 앞뒤 공백', '주민번호 900514 - 1234567'],
  ['문장 끝', '주민번호는 900514-2234567'],
  ['한글에 바로 붙음', '번호900514-1234567입니다'],
  ['여러 줄 중 하나', '예약 목록 보여 줘\n환자: 900514-1234567\n오늘 기준'],
];

const 통과시킬_것 = [
  ['생년월일만', '정유나 900514 본인 확인'],
  ['생년월일 + 인증번호 4자리', '환자 정유나 / 900514 / 7731로 로그인'],
  ['전화번호', '010-1234-5678로 연락'],
  ['날짜', '2027-03-08 09:00 예약을 10:00으로 옮겨 줘'],
  ['더 긴 숫자', '주문번호 12345678901234'],
  ['평범한 문장', '예약 변경 화면에 사유 입력칸 추가해 줘'],
];

for (const [이름, prompt] of 막을_것) {
  test(`막는다: ${이름}`, () => {
    const { stdout, result } = runHook(prompt);
    assert.equal(result?.decision, 'block');
    assert.match(result.reason, /주민등록번호/);
    assert.match(result.reason, /지우고 다시 보내/);
    // 막힌 번호를 어떤 조각으로도 다시 보여 주지 않는다.
    for (const 조각 of ['900514', '1234567', '2234567']) {
      assert.ok(!stdout.includes(조각), `출력에 ${조각}이(가) 들어 있다`);
    }
  });
}

for (const [이름, prompt] of 통과시킬_것) {
  test(`통과시킨다: ${이름}`, () => {
    const { stdout } = runHook(prompt);
    assert.equal(stdout, '');
  });
}

test('입력이 JSON이 아니어도 원문에서 번호를 찾아 막는다', () => {
  const r = spawnSync(process.execPath, [SCRIPT], { input: 'garbage 900514-1234567', encoding: 'utf8' });
  assert.equal(JSON.parse(r.stdout).decision, 'block');
});
