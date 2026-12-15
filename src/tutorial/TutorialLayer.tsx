import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { errorMessage } from '../api/client';
import { createWorkspace, listFolders, listMyWorkspaces } from '../api/workspace';
import { getMe } from '../api/user';
import Toast, { type ToastMessage } from '../components/Toast';
import TutorialCoachmark from './TutorialCoachmark';
import TutorialModal from './TutorialModal';
import { isDemoScreen } from './demoApi';
import { TUTORIAL_COACHMARKS, type CoachmarkDef } from './tutorialSteps';
import {
  closeTutorial,
  closeWelcome,
  finishTour,
  moveTour,
  openTutorial,
  quitTour,
  showTutorialStep,
  startTour,
  useTutorial,
  type TutorialPlace,
  type TutorialStepNo,
} from './tutorialStore';
import WelcomeModal from './WelcomeModal';
import styles from './TutorialLayer.module.css';

const CARD_WIDTH = 320;
// 대상과 말풍선 사이 (꼬리 8px 포함)
const GAP_PX = 16;
// 꼬리 가운데가 말풍선 가장자리에서 떨어진 기본 거리 (피그마 꼬리 left 24 + 8)
const ARROW_OFFSET = 32;
const ARROW_MIN = 16;
// 말풍선보다 넓은(높은) 대상은 왼쪽(위)에서 이만큼 들어간 곳을 가리킨다
const WIDE_TARGET_POINT = 52;
const EDGE_PX = 8;
// 대상 테두리를 대상보다 조금 크게 그린다
const HIGHLIGHT_PADDING = 4;

/** 대상 요소들. 같은 값을 단 요소가 여럿이면 모두 묶어 하나로 밝힌다 (예: 이메일 초대 줄 + 링크 줄) */
function findTargets(target: string) {
  return [...document.querySelectorAll<HTMLElement>(`[data-tutorial="${target}"]`)];
}

/**
 * 대상들을 모두 감싸는 사각형. data-tutorial-fit이 있으면 그 요소 대신 안의 내용(목록은 항목마다)만 감싼다
 * (가로를 다 쓰는 묶음에서 카드가 있는 데까지만 밝히려고. 피그마 "기본 양식이 모여 있어요")
 */
function unionRect(elements: HTMLElement[]) {
  const boxes = elements.flatMap((element) => {
    if (!element.hasAttribute('data-tutorial-fit')) {
      return [element.getBoundingClientRect()];
    }
    // 제목은 글자가 있는 데까지, 목록은 항목마다
    const titles = [...element.querySelectorAll<HTMLElement>(':scope > :not(ul)')].map((child) => {
      const range = document.createRange();
      range.selectNodeContents(child);
      return range.getBoundingClientRect();
    });
    const items = [...element.querySelectorAll<HTMLElement>(':scope > ul > li')].map((item) => item.getBoundingClientRect());
    return [...titles, ...items];
  });
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  const right = Math.max(...boxes.map((box) => box.right));
  const bottom = Math.max(...boxes.map((box) => box.bottom));
  return { left, top, width: right - left, height: bottom - top };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/**
 * 대상 둘레에 말풍선을 놓을 자리와 꼬리 위치. 꼬리는 대상 가운데를 가리키고,
 * 말풍선보다 넓은 대상은 왼쪽 가까이를 가리킨다 (피그마 "내가 만든 양식은 여기에").
 * 정한 쪽에 자리가 없으면 반대쪽에 둔다
 */
function placeCard(def: CoachmarkDef, rect: DOMRect, cardHeight: number) {
  const centerY = rect.top + rect.height / 2;
  if (def.arrow === 'top' || def.arrow === 'bottom') {
    const pointX = rect.width > CARD_WIDTH ? rect.left + WIDE_TARGET_POINT : rect.left + rect.width / 2;
    const left = clamp(pointX - ARROW_OFFSET, EDGE_PX, window.innerWidth - CARD_WIDTH - EDGE_PX);
    const below = rect.bottom + GAP_PX;
    const above = rect.top - GAP_PX - cardHeight;
    const fitsBelow = below + cardHeight <= window.innerHeight - EDGE_PX;
    const fitsAbove = above >= EDGE_PX;
    const arrow = def.arrow === 'top' ? (fitsBelow || !fitsAbove ? 'top' : 'bottom') : fitsAbove || !fitsBelow ? 'bottom' : 'top';
    return {
      arrow,
      left,
      top: arrow === 'top' ? below : above,
      arrowOffset: clamp(pointX - left, ARROW_MIN, CARD_WIDTH - ARROW_MIN),
    } as const;
  }
  const right = rect.right + GAP_PX;
  const leftSide = rect.left - GAP_PX - CARD_WIDTH;
  const fitsRight = right + CARD_WIDTH <= window.innerWidth - EDGE_PX;
  const fitsLeft = leftSide >= EDGE_PX;
  const arrow = def.arrow === 'left' ? (fitsRight || !fitsLeft ? 'left' : 'right') : fitsLeft || !fitsRight ? 'right' : 'left';
  // 말풍선보다 키가 큰 대상은 위쪽 가까이를 가리킨다 (피그마 "연습 회의가 시작됐어요", "결정과 안건 전환은 자동이에요")
  const pointY = rect.height > cardHeight ? rect.top + WIDE_TARGET_POINT : centerY;
  const top = clamp(pointY - ARROW_OFFSET, EDGE_PX, window.innerHeight - cardHeight - EDGE_PX);
  return {
    arrow,
    left: arrow === 'left' ? right : leftSide,
    top,
    arrowOffset: clamp(pointY - top, ARROW_MIN, cardHeight - ARROW_MIN),
  } as const;
}

/**
 * 튜토리얼을 돌릴 기본 워크스페이스와 기본 폴더.
 * 피그마는 가입하면 기본 워크스페이스가 생긴다고 보지만 지금은 생기지 않아, 하나도 없으면 "OOO의 워크스페이스"를 만든다
 */
async function resolvePlace(): Promise<TutorialPlace> {
  let workspaces = await listMyWorkspaces();
  if (workspaces.length === 0) {
    const me = await getMe();
    workspaces = [await createWorkspace(`${me.name}의 워크스페이스`)];
  }
  const workspace = workspaces.find((item) => item.isOwner) ?? workspaces[0];
  const folders = await listFolders(workspace.workspaceId);
  const folder = folders.find((item) => item.isDefault) ?? folders[0];
  return { workspaceId: workspace.workspaceId, folderId: folder.folderId };
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 말풍선이 떠 있는 동안: 대상만 밝히고 대상 테두리, 말풍선을 그린다 */
function TourOverlay({ step, index }: { step: TutorialStepNo; index: number }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { place } = useTutorial();
  const marks = TUTORIAL_COACHMARKS[step];
  const def = marks[index];
  const [rect, setRect] = useState<Rect | null>(null);
  const [cardHeight, setCardHeight] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const wasShownRef = useRef(false);
  const isLast = index === marks.length - 1;
  const isPractice = step === 4;

  // 데모 회의, 회의록 화면에서 끝내면 홈으로 돌아간다 (데모 화면에서 더 누를 수 없게)
  const leaveDemo = useCallback(() => {
    if (isDemoScreen(window.location.pathname)) {
      navigate('/home');
    }
  }, [navigate]);
  const endTour = useCallback(
    (end: () => void) => {
      leaveDemo();
      end();
    },
    [leaveDemo],
  );

  const goNext = useCallback(() => {
    if (isLast) {
      endTour(finishTour);
    } else {
      moveTour(index + 1);
    }
  }, [endTour, index, isLast]);

  // 이 말풍선의 화면으로 옮긴다
  const path = def ? def.path(place) : null;
  useEffect(() => {
    if (path && location.pathname !== path) {
      navigate(path);
    }
    // 주소가 바뀔 때마다가 아니라 말풍선이 바뀔 때만 옮긴다 (사용자가 다른 곳을 눌러도 끌고 오지 않게)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);

  // 대상 위치를 매 프레임 따라간다 (창이 열리며 움직이거나 늦게 그려져도 맞춘다)
  useEffect(() => {
    wasShownRef.current = false;
    setRect(null);
    if (!def) {
      return undefined;
    }
    let frame = 0;
    const update = () => {
      const elements = findTargets(def.target);
      if (elements.length > 0) {
        wasShownRef.current = true;
        const box = unionRect(elements);
        setRect((prev) =>
          prev && prev.left === box.left && prev.top === box.top && prev.width === box.width && prev.height === box.height
            ? prev
            : { left: box.left, top: box.top, width: box.width, height: box.height },
        );
      } else {
        setRect(null);
        // 창이 닫혀 대상이 사라지면 넘어간다 (기본 양식 고르기)
        if (def.advance === 'gone' && wasShownRef.current) {
          goNext();
          return;
        }
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [def, goNext]);

  // 대상을 눌러야 넘어가는 말풍선
  useEffect(() => {
    if (!def || def.advance !== 'click') {
      return undefined;
    }
    const handleClick = (event: MouseEvent) => {
      const { target } = event;
      if (target instanceof Node && findTargets(def.target).some((element) => element.contains(target))) {
        // 누른 동작(창 열기 등)이 먼저 일어나게 한 박자 늦게 넘긴다
        window.setTimeout(goNext, 0);
      }
    };
    document.addEventListener('click', handleClick, true);
    return () => document.removeEventListener('click', handleClick, true);
  }, [def, goNext]);

  useLayoutEffect(() => {
    if (cardRef.current) {
      setCardHeight(cardRef.current.offsetHeight);
    }
  }, [rect, def]);

  if (!def || !rect || def.advance === 'wait') {
    return null;
  }
  const box = {
    left: rect.left - HIGHLIGHT_PADDING,
    top: rect.top - HIGHLIGHT_PADDING,
    width: rect.width + HIGHLIGHT_PADDING * 2,
    height: rect.height + HIGHLIGHT_PADDING * 2,
  };
  const placed = placeCard(def, new DOMRect(box.left, box.top, box.width, box.height), cardHeight);
  const isAction = def.advance === 'click' || def.advance === 'gone';
  // 대상을 눌러야 하면 대상 자리만 비우고 나머지 클릭을 막는다. [다음]으로 넘기는 말풍선은 모두 막는다. 창이 닫히길 기다리면 막지 않는다
  const blockers =
    def.advance === 'gone'
      ? []
      : def.advance === 'click'
        ? [
            { left: 0, top: 0, width: '100%', height: box.top },
            { left: 0, top: box.top + box.height, width: '100%', bottom: 0 },
            { left: 0, top: box.top, width: box.left, height: box.height },
            { left: box.left + box.width, top: box.top, right: 0, height: box.height },
          ]
        : [{ inset: 0 }];

  return createPortal(
    <div className={styles.layer}>
      {blockers.map((blocker, blockerIndex) => (
        // eslint-disable-next-line react/no-array-index-key
        <div key={blockerIndex} className={styles.blocker} style={blocker} />
      ))}
      <div
        className={[styles.highlight, def.inModal ? '' : styles.dim, isAction ? styles.thick : ''].filter(Boolean).join(' ')}
        style={box}
      />
      <TutorialCoachmark
        ref={cardRef}
        arrow={placed.arrow}
        arrowOffset={placed.arrowOffset}
        stepLabel={`${marks.slice(0, index + 1).filter((mark) => !mark.continues).length} / ${
          marks.filter((mark) => !mark.continues).length
        }`}
        title={def.title}
        body={def.body}
        hint={def.hint}
        nextLabel={isAction ? undefined : isLast ? '완료' : '다음'}
        isPractice={isPractice}
        style={{ left: placed.left, top: placed.top, visibility: cardHeight ? 'visible' : 'hidden' }}
        onNext={goNext}
        onSkip={() => endTour(isPractice ? quitTour : finishTour)}
      />
    </div>,
    document.body,
  );
}

/**
 * QA 147 온보딩 튜토리얼 (피그마 4759:13169): 환영 모달, 튜토리얼 모달, 실제 화면 위 말풍선.
 * 모든 화면 위에 한 번만 그린다
 */
export default function TutorialLayer() {
  const navigate = useNavigate();
  const { isWelcomeOpen, modalStep, tour, completed } = useTutorial();
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  const go = async (step: TutorialStepNo) => {
    if (isStarting) {
      return;
    }
    // 연습 회의, 회의록은 데모 데이터라 실제 워크스페이스가 필요 없다 (화면은 말풍선이 옮긴다)
    if (step >= 4) {
      startTour(step, null);
      return;
    }
    setIsStarting(true);
    try {
      startTour(step, await resolvePlace());
    } catch (error) {
      setToast({ text: errorMessage(error), variant: 'error' });
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <>
      {isWelcomeOpen && <WelcomeModal onStart={() => openTutorial()} onLater={closeWelcome} />}
      {modalStep !== null && (
        <TutorialModal
          step={modalStep}
          completed={completed}
          onSelect={showTutorialStep}
          onGo={(step) => void go(step)}
          onClose={closeTutorial}
          onFinish={() => {
            closeTutorial();
            navigate('/home');
          }}
        />
      )}
      {tour && <TourOverlay key={`${tour.step}-${tour.index}`} step={tour.step} index={tour.index} />}
      {toast && <Toast message={toast} onClose={() => setToast(null)} />}
    </>
  );
}
