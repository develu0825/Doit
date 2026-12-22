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
  const { idlePerm, ext, desk } = useAutoStore();
  const [closed, setClosed] = useState(closedBefore);
  const idleDone = idlePerm === 'granted' || idlePerm === 'unsupported';
  const extDone = ext !== null;
  const deskDone = desk !== null;
  if (closed || (idleDone && extDone && deskDone)) return null;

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
      {!extDone && <ExtSteps />}

      <div className="mt-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-text">데스크톱 도우미</div>
          <div className="text-[10px] text-dim">VS Code·인텔리제이면 작업, 디스코드·게임이면 수면</div>
        </div>
        {deskDone ? (
          <span className="text-ok">연결됨</span>
        ) : (
          <a href={HELPER_URL} target="_blank" rel="noreferrer" className="rounded-[3px] bg-[#ffba78] px-2 py-1 text-[#2a160c] outline-none">
            받기
          </a>
        )}
      </div>
      {!deskDone && <p className="mt-1 text-[10px] leading-relaxed text-dim">설치하고 실행하면 메뉴 막대(작업 표시줄)에 아이콘이 생겨요. 켜 두면 알아서 연결돼요.</p>}
    </div>
  );
}

const HELPER_URL = 'https://github.com/ilfpns/Doit/releases/latest';

/** 크롬 확장 설치 방법 (웹스토어에 올리기 전까지는 직접 불러오기) */
function ExtSteps() {
  return (
    <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-[10px] leading-relaxed text-dim">
      <li>chrome://extensions 열고 오른쪽 위 개발자 모드 켜기</li>
      <li>압축해제된 확장 프로그램 로드 → 저장소의 extension 폴더 선택</li>
      <li>이 탭 새로고침</li>
    </ol>
  );
}
