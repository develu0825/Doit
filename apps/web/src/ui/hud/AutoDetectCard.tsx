import { useState } from 'react';
import { enableIdleDetection } from '../../hooks/useAutoPresence';
import { useAutoStore } from '../../stores/auto';

const KEY = 'doit.autoCard.closed';
const closedBefore = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

/**
 * 처음 들어왔을 때 한 번: 자동 감지 권한 켜기.
 * 1) 자리 비움 감지 (브라우저 권한) 2) 크롬 확장 프로그램 (작업 탭·딴짓 탭 구분)
 */
export function AutoDetectCard() {
  const { idlePerm, ext } = useAutoStore();
  const [closed, setClosed] = useState(closedBefore);
  const idleDone = idlePerm === 'granted' || idlePerm === 'unsupported';
  const extDone = ext !== null;
  if (closed || (idleDone && extDone)) return null;

  const close = () => {
    setClosed(true);
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* 저장 못 해도 이번엔 닫힌다 */
    }
  };

  return (
    <div className="panel pointer-events-auto w-[min(88vw,280px)] px-4 py-3 text-xs">
      <div className="flex items-center justify-between">
        <div className="text-[13px] text-text">자동 감지</div>
        <button onClick={close} className="text-dim outline-none hover:text-muted" aria-label="닫기">
          닫기
        </button>
      </div>
      <p className="mt-1 leading-relaxed text-muted">하고 있는 일에 맞춰 알아서 작업 중이나 수면으로 바꿔요. 무엇을 보는지는 서버에 올라가지 않아요.</p>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-text">자리 비움 감지</div>
          <div className="text-[10px] text-dim">5분 동안 안 만지거나 화면이 잠기면 수면</div>
        </div>
        {idleDone ? (
          <span className="text-ok">켜짐</span>
        ) : idlePerm === 'denied' ? (
          <span className="text-dim" title="주소창 왼쪽 사이트 설정에서 바꿀 수 있어요">거절됨</span>
        ) : (
          <button onClick={enableIdleDetection} className="rounded-[3px] bg-[#ffba78] px-2 py-1 text-[#2a160c] outline-none">
            켜기
          </button>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-text">크롬 확장 프로그램</div>
          <div className="text-[10px] text-dim">GitHub·백준이면 작업, 유튜브·디스코드면 수면</div>
        </div>
        {extDone ? <span className="text-ok">연결됨</span> : <span className="text-dim">미설치</span>}
      </div>
      {!extDone && (
        <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-[10px] leading-relaxed text-dim">
          <li>chrome://extensions 열고 오른쪽 위 개발자 모드 켜기</li>
          <li>압축해제된 확장 프로그램 로드 → 저장소의 extension 폴더 선택</li>
          <li>이 탭 새로고침</li>
        </ol>
      )}
    </div>
  );
}
