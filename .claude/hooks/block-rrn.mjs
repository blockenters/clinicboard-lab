#!/usr/bin/env node
// UserPromptSubmit 훅: 프롬프트에 주민등록번호가 있으면 Claude에게 넘기지 않고 막는다.
//
// 잡는 형식: 900514-1234567, 9005141234567, 900514 1234567
// 통과시키는 것: 생년월일 6자리만 있는 문장 (예: "정유나 900514 본인 확인")
//
// 막을 때는 {"decision":"block","reason":...}을 stdout으로 내보낸다.
// 이렇게 하면 프롬프트는 처리되지 않고 대화에서도 지워지며, reason은 사용자에게만 보인다.
// reason에는 찾은 번호를 절대 넣지 않는다.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 앞뒤가 숫자가 아닌 6자리 + (하이픈 / 공백 / 없음) + 7자리.
// 하이픈 앞뒤 공백("900514 - 1234567")도 잡는다.
// 날짜·성별 자리는 일부러 검사하지 않는다. 오타가 난 번호도 새지 않게 넓게 잡는 쪽을 택했다.
const RRN = /(?<!\d)\d{6}(?:[ \t]*-[ \t]*|[ \t]+)?\d{7}(?!\d)/;

export function containsRrn(text) {
  return typeof text === 'string' && RRN.test(text);
}

export const BLOCK_REASON = [
  '프롬프트에 주민등록번호로 보이는 번호(6자리-7자리)가 있어 Claude에게 보내지 않았습니다.',
  '주민등록번호는 환자 개인정보라 대화 기록에 남기면 안 됩니다.',
  '번호를 지우고 다시 보내 주세요. 본인 확인이 필요하면 생년월일 6자리만 쓰면 됩니다.',
].join('\n');

// 훅 입력(JSON 문자열)을 받아 내보낼 결과를 돌려준다. 막지 않으면 null.
export function decide(rawInput) {
  let prompt;
  try {
    prompt = JSON.parse(rawInput).prompt;
  } catch {
    // 입력을 해석하지 못하면 원문 전체를 검사한다(번호가 새는 쪽보다 막는 쪽이 낫다).
    prompt = rawInput;
  }
  if (typeof prompt !== 'string') prompt = String(rawInput ?? '');
  return containsRrn(prompt) ? { decision: 'block', reason: BLOCK_REASON } : null;
}

function main() {
  const raw = readFileSync(0, 'utf8');
  const result = decide(raw);
  if (result) process.stdout.write(JSON.stringify(result));
  process.exit(0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
