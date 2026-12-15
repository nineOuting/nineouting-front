import { useSyncExternalStore } from 'react';

/**
 * QA 147 온보딩 튜토리얼 상태 (피그마 4759:13169).
 * 끝낸 단계는 사용자마다 브라우저에 남긴다. 환영 모달은 이 브라우저에서 가입한 사람에게 한 번만 띄운다
 */

export type TutorialStepNo = 1 | 2 | 3 | 4 | 5;
export const TUTORIAL_STEP_COUNT = 5;

// 가입을 마친 이메일. 그 사람이 처음 홈에 오면 환영 모달을 띄우고 지운다
const WELCOME_KEY = 'nepnep-tutorial-welcome';
// 사용자 id별 끝낸 단계
const PROGRESS_KEY = 'nepnep-tutorial-progress';

/** 말풍선 안내 중인 위치: 몇 단계의 몇 번째 말풍선인지 */
export interface TutorialTour {
  step: TutorialStepNo;
  index: number;
}

/** 튜토리얼을 돌릴 실제 화면 (기본 워크스페이스와 기본 폴더) */
export interface TutorialPlace {
  workspaceId: number;
  folderId: number;
}

interface TutorialState {
  userId: number | null;
  isWelcomeOpen: boolean;
  /** 튜토리얼 모달에서 보고 있는 단계. 'done'은 다 끝낸 화면. null이면 닫힘 */
  modalStep: TutorialStepNo | 'done' | null;
  tour: TutorialTour | null;
  place: TutorialPlace | null;
  completed: TutorialStepNo[];
}

let state: TutorialState = {
  userId: null,
  isWelcomeOpen: false,
  modalStep: null,
  tour: null,
  place: null,
  completed: [],
};
const listeners = new Set<() => void>();

function setState(patch: Partial<TutorialState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTutorial() {
  return useSyncExternalStore(subscribe, () => state);
}

/** 지금 떠 있는 말풍선을 화면이 알아야 할 때 (예: 멤버 관리 창을 열어 둔다) */
export function useTutorialTour() {
  return useTutorial().tour;
}

function readProgress(): Record<string, TutorialStepNo[]> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, TutorialStepNo[]>) : {};
  } catch {
    return {};
  }
}

function saveCompleted(completed: TutorialStepNo[]) {
  if (state.userId === null) {
    return;
  }
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({ ...readProgress(), [state.userId]: completed }));
  } catch {
    // 저장하지 못해도 이번 접속 동안은 그대로 쓴다
  }
}

/** 가입을 마친 이메일을 남긴다 (그 사람이 처음 로그인해 홈에 오면 환영 모달) */
export function rememberSignup(email: string) {
  try {
    localStorage.setItem(WELCOME_KEY, email.trim().toLowerCase());
  } catch {
    // 저장하지 못하면 환영 모달 없이 시작한다
  }
}

/** 홈에서 부른다: 로그인한 사람을 알리고, 방금 가입한 사람이면 환영 모달을 띄운다 */
export function initTutorial(userId: number, email: string) {
  if (state.userId !== userId) {
    setState({ userId, completed: readProgress()[userId] ?? [], modalStep: null, tour: null, place: null });
  }
  try {
    if (localStorage.getItem(WELCOME_KEY) === email.trim().toLowerCase()) {
      localStorage.removeItem(WELCOME_KEY);
      setState({ isWelcomeOpen: true });
    }
  } catch {
    // 읽지 못하면 환영 모달을 띄우지 않는다
  }
}

/** 처음 열 단계: 아직 끝내지 않은 첫 단계, 다 끝냈으면 완료 화면 */
function firstOpenStep(completed: TutorialStepNo[]): TutorialStepNo | 'done' {
  for (let step = 1; step <= TUTORIAL_STEP_COUNT; step += 1) {
    if (!completed.includes(step as TutorialStepNo)) {
      return step as TutorialStepNo;
    }
  }
  return 'done';
}

export function closeWelcome() {
  setState({ isWelcomeOpen: false });
}

/** 환영 모달 [튜토리얼 시작하기], 도움말 [튜토리얼 다시 보기] */
export function openTutorial(step?: TutorialStepNo) {
  setState({ isWelcomeOpen: false, tour: null, modalStep: step ?? firstOpenStep(state.completed) });
}

export function showTutorialStep(step: TutorialStepNo) {
  setState({ modalStep: step });
}

export function closeTutorial() {
  setState({ modalStep: null, tour: null });
}

/** [○○ 가기]: 모달을 닫고 첫 말풍선부터 */
export function startTour(step: TutorialStepNo, place: TutorialPlace | null) {
  setState({ modalStep: null, tour: { step, index: 0 }, place: place ?? state.place });
}

export function moveTour(index: number) {
  if (state.tour) {
    setState({ tour: { ...state.tour, index } });
  }
}

/**
 * 단계를 마쳤거나 건너뛰었다: 끝낸 단계로 남기고 모달로 돌아가 다음 단계를 보여 준다.
 * 다 끝냈으면 완료 화면
 */
export function finishTour() {
  if (!state.tour) {
    return;
  }
  const { step } = state.tour;
  const completed = state.completed.includes(step) ? state.completed : [...state.completed, step];
  saveCompleted(completed);
  setState({ completed, tour: null, modalStep: firstOpenStep(completed) });
}

/** 연습 회의 [연습 그만하기]: 끝낸 단계로 치지 않고 모달로 돌아간다 */
export function quitTour() {
  if (!state.tour) {
    return;
  }
  setState({ modalStep: state.tour.step, tour: null });
}

export function getTutorialPlace() {
  return state.place;
}
