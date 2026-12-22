import { normalizeAppearance, type Appearance } from './avatar';

/**
 * 닉네임/외형 중복 검사용 키. 서버가 names/{key}, looks/{key} 문서로 "선점"한다.
 * 두 키 모두 Firestore 문서 ID로 바로 쓸 수 있는 문자열이다.
 */

/** 보이지 않는 문자(공백류 + 폭 없는 문자 + 한글 채움 문자). "철수"와 "철 수"를 다른 이름으로 만들 수 없게 한다. */
const INVISIBLE = /[\sᅟᅠ​-‍⁠ㅤ﻿ﾠ]/gu;

/** 대소문자·공백·전각/반각 차이를 무시한 닉네임 비교값. 남는 글자가 없으면 빈 문자열. */
export function normalizeNickname(name: string): string {
  return name.normalize('NFKC').toLowerCase().replace(INVISIBLE, '');
}

/**
 * 닉네임 선점 문서 ID. 문서 ID에 못 쓰는 '/'와 '.', '..', '__x__' 같은 예약 형태가
 * 나오지 않도록 퍼센트 인코딩하고 '.', '_' 도 인코딩한다. 빈 닉네임이면 빈 문자열.
 */
export function nicknameKey(name: string): string {
  return encodeURIComponent(normalizeNickname(name)).replace(/\./g, '%2E').replace(/_/g, '%5F');
}

/** 외형 선점 문서 ID. 장착 아이템은 포함하지 않고 기본 외형 6가지만 본다. */
export function appearanceKey(a: Partial<Appearance> | null | undefined): string {
  const n = normalizeAppearance(a);
  return `${n.skin}-${n.hair}-${n.hairStyle}-${n.top}-${n.bottom}-${n.shoes}`;
}
