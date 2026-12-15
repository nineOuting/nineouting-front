import step1Visual from '../assets/tutorial/step1.png';
import step2Visual from '../assets/tutorial/step2.png';
import step3Visual from '../assets/tutorial/step3.png';
import step4Visual from '../assets/tutorial/step4.png';
import step5Visual from '../assets/tutorial/step5.png';
import { DEMO_MINUTES_MEETING_ID, DEMO_WAITING_MEETING_ID, DEMO_WORKSPACE_ID } from './demoApi';
import type { TutorialPlace, TutorialStepNo } from './tutorialStore';

/** 튜토리얼 모달 한 단계 (피그마 TutorialModal step=1~5) */
export interface TutorialStepInfo {
  step: TutorialStepNo;
  /** 왼쪽 목록의 묶음 이름 */
  group: string;
  label: string;
  description: string[];
  actionLabel: string;
  visual: string;
}

export const TUTORIAL_STEPS: TutorialStepInfo[] = [
  {
    step: 1,
    group: '워크스페이스',
    label: '워크스페이스 한눈에 보기',
    description: [
      '프로젝트나 팀 단위로 폴더를 만들고, 그 안에서 회의를 관리해요.',
      '팀원을 초대하면 같은 공간에서 함께 볼 수 있어요.',
    ],
    actionLabel: '워크스페이스 둘러보기',
    visual: step1Visual,
  },
  {
    step: 2,
    group: '워크스페이스',
    label: '회의록 양식 관리',
    description: [
      '넵넵 기본 양식과 워크스페이스 기본 양식, 내가 만든 양식을 한곳에서 관리해요.',
      '쓰던 회의록 PDF를 올려 양식으로 가져올 수도 있어요.',
    ],
    actionLabel: '양식 둘러보기',
    visual: step2Visual,
  },
  {
    step: 3,
    group: '회의',
    label: '회의 만들기',
    description: [
      '폴더 안에서 회의를 만들고, 참석자와 안건을 미리 정해 두세요.',
      '안건이 있으면 회의 중 대화가 안건별로 정리돼요.',
    ],
    actionLabel: '회의 만들러 가기',
    visual: step3Visual,
  },
  {
    step: 4,
    group: '회의',
    label: '연습 회의 해 보기',
    description: [
      '연습 회의에서 실시간 정리와 넵넵 AI를 직접 써 보세요.',
      '실제 회의처럼 대화가 흘러가니, 안내를 따라 하나씩 눌러 보세요.',
    ],
    actionLabel: '연습 회의 시작하기',
    visual: step4Visual,
  },
  {
    step: 5,
    group: '회의록',
    label: '회의록 완성하고 공유하기',
    description: [
      '회의가 끝나면 넵넵이 회의록 초안을 만들어 둬요.',
      '고쳐서 작성 완료하면 팀원에게 공유되고, 아카이브에 모여요.',
    ],
    actionLabel: '회의록 보러 가기',
    visual: step5Visual,
  },
];

export type CoachmarkArrow = 'top' | 'bottom' | 'left' | 'right';

/**
 * 말풍선 하나 (피그마 TutorialCoachmark).
 * advance: next는 [다음]/[완료], click은 대상을 눌러야, gone은 대상(창)이 닫혀야 넘어간다
 */
export interface CoachmarkDef {
  /** 가리킬 요소의 data-tutorial 값 */
  target: string;
  title: string;
  body: string;
  /** 직접 눌러야 넘어가는 단계의 굵은 보라 안내 문구 */
  hint?: string;
  arrow: CoachmarkArrow;
  /** wait: 말풍선 없이 화면이 다음으로 넘기길 기다린다 (연습 회의 끝내기 창) */
  advance: 'next' | 'click' | 'gone' | 'wait';
  /** 창 안의 대상: 창이 이미 뒤를 어둡게 하므로 따로 어둡게 하지 않고 테두리만 (피그마 Overlay + Highlight) */
  inModal?: boolean;
  /** 앞 말풍선을 이어 가는 말풍선: 번호를 따로 세지 않는다 (피그마: 기본 양식 안내와 고르기가 둘 다 3 / 3) */
  continues?: boolean;
  /** 이 말풍선을 띄울 화면 주소. 연습 회의처럼 워크스페이스가 필요 없으면 place가 없다 */
  path: (place: TutorialPlace | null) => string | null;
}

const workspacePath = (place: TutorialPlace | null) => (place ? `/workspaces/${place.workspaceId}` : null);
const folderPath = (place: TutorialPlace | null) => (place ? `/folders/${place.folderId}` : null);
const templatesPath = () => '/templates';
export const TUTORIAL_PRACTICE_PATH = '/tutorial/practice';
const practicePath = () => TUTORIAL_PRACTICE_PATH;

export const TUTORIAL_COACHMARKS: Record<TutorialStepNo, CoachmarkDef[]> = {
  1: [
    {
      target: 'ws-invite',
      title: '이메일이나 링크로 초대해요',
      body: '초대 메일을 보내거나 링크를 복사해 팀원에게 전달해 보세요. 혼자 먼저 써 볼 거라면 건너뛰어도 돼요.',
      arrow: 'left',
      advance: 'next',
      inModal: true,
      path: workspacePath,
    },
    {
      target: 'ws-new-folder',
      title: '폴더로 회의를 모아요',
      body: '[+ 새 폴더]를 누르면 프로젝트나 팀 단위로 폴더를 만들 수 있어요. ',
      arrow: 'right',
      advance: 'next',
      path: workspacePath,
    },
    {
      target: 'ws-default-template',
      title: '기본 회의록 양식을 정해요',
      body: '이 워크스페이스에서 새 회의를 만들 때 먼저 선택될 양식이에요. [변경]을 눌러 골라 보세요.',
      arrow: 'top',
      advance: 'click',
      path: workspacePath,
    },
    {
      target: 'ws-template-picker',
      title: '팀에 맞는 양식을 골라요',
      body: '고른 양식은 새 회의에 먼저 적용돼요. 이미 만든 회의는 그대로예요.',
      arrow: 'left',
      advance: 'gone',
      inModal: true,
      continues: true,
      path: workspacePath,
    },
  ],
  2: [
    {
      target: 'tpl-default',
      title: '기본 양식이 모여 있어요',
      body: '넵넵이 제공하는 양식과 워크스페이스 기본 양식이에요. 앞에서 정한 워크스페이스 기본 양식도 여기서 볼 수 있어요.',
      arrow: 'left',
      advance: 'next',
      path: templatesPath,
    },
    {
      target: 'tpl-mine',
      title: '내가 만든 양식은 여기에',
      body: '직접 만들거나 고친 양식이 내 양식에 모여요. 회의를 만들 때 골라 쓸 수 있어요.',
      arrow: 'top',
      advance: 'next',
      path: templatesPath,
    },
    {
      target: 'tpl-import',
      title: '쓰던 양식을 가져올 수 있어요',
      body: '쓰던 회의록 PDF를 올리면 항목을 분석해 넵넵 양식으로 바꿔 줘요.',
      arrow: 'right',
      advance: 'next',
      path: templatesPath,
    },
  ],
  3: [
    {
      target: 'folder-new-meeting',
      title: '폴더에서 회의를 만들어요',
      body: '[+ 새 회의]를 누르면 회의를 만들 수 있어요. 폴더 안에서 만들면 이 폴더가 자동으로 정해져요.',
      arrow: 'right',
      advance: 'next',
      path: folderPath,
    },
    {
      target: 'meeting-create-basic',
      title: '기본 정보만 넣으면 돼요',
      body: '기본 정보를 입력해 회의가 만들어져요. 자주 반복되는 회의라면 [이전 회의 설정 불러오기]로 지난 회의 설정을 그대로 가져와 다시 입력하지 않아도 돼요.',
      arrow: 'left',
      advance: 'next',
      inModal: true,
      path: (place) => (place ? `/folders/${place.folderId}/meetings/new` : null),
    },
    {
      target: 'waiting-agenda',
      title: '회의 전에 안건을 정리해 두세요',
      body: '안건과 결정할 사항을 미리 적어 둘수록 정리가 더 정확해져요. 바로 시작해도 넵넵이 대화를 듣고 안건을 제안해 줘요.',
      arrow: 'left',
      advance: 'next',
      // 회의를 실제로 만들지 않고 데모 회의의 대기 화면을 보여 준다
      path: () => `/meetings/${DEMO_WAITING_MEETING_ID}`,
    },
  ],
  // 피그마 "튜토리얼 연습 회의" 01~08
  4: [
    {
      target: 'practice-transcript',
      title: '연습 회의가 시작됐어요',
      body: '가상의 팀원들이 회의를 진행해요. 대화가 여기에 실시간으로 적히고, 넵넵이 가운데에 안건별로 정리해 줘요.',
      arrow: 'right',
      advance: 'next',
      path: practicePath,
    },
    {
      target: 'practice-suggestion',
      title: '넵넵이 안건을 제안해요',
      body: '등록해 둔 안건이 있으면 주제에 맞게 내용을 정리해 주고, 새로운 안건을 발견하면 알려 줘요.',
      hint: '[안건 등록]을 눌러 보세요',
      arrow: 'top',
      advance: 'click',
      path: practicePath,
    },
    {
      target: 'practice-todo',
      title: '할 일을 넵넵이 찾아 줘요',
      body: '대화에서 할 일이 나오면 담당자와 기한을 찾아 보라색 칩으로 붙여 줘요.',
      hint: '칩을 눌러 보세요',
      arrow: 'bottom',
      advance: 'click',
      path: practicePath,
    },
    {
      target: 'practice-agendas',
      title: '결정과 안건 전환은 자동이에요',
      body: '결정이 정리되면 반짝 표시되고, 안건이 마무리되면 넵넵이 다음 안건으로 넘겨요.',
      arrow: 'left',
      advance: 'next',
      path: practicePath,
    },
    {
      target: 'practice-chat-tab',
      title: '어려운 용어는 먼저 알려 줘요',
      body: '회의 중에 낯선 용어가 나오면 넵넵이 넵넵 AI 탭에 설명을 먼저 올려 둬요.',
      hint: '[넵넵 AI]를 눌러 보세요',
      arrow: 'right',
      advance: 'click',
      path: practicePath,
    },
    {
      target: 'practice-chat-suggestions',
      title: '궁금한 건 넵넵 AI에게',
      body: '나만 보이는 AI예요. 놓친 내용이나 지금까지 정리된 걸 물어보세요.',
      hint: '질문을 눌러 보세요',
      arrow: 'bottom',
      advance: 'click',
      path: practicePath,
    },
    {
      target: 'practice-end',
      title: '남은 안건을 정리하고 끝내요',
      body: '[회의 끝내기]를 누르면 결론이 나지 않은 안건 중 다음 회의로 넘길 안건을 고를 수 있어요.',
      hint: '[회의 끝내기]를 눌러 보세요',
      arrow: 'right',
      advance: 'click',
      path: practicePath,
    },
    {
      // 08 남은 안건 고르기: 말풍선 없이 연습 회의 화면이 끝내기 창의 결과로 넘긴다
      target: 'practice-end-modal',
      title: '',
      body: '',
      arrow: 'top',
      advance: 'wait',
      continues: true,
      path: practicePath,
    },
  ],
  // 피그마 "튜토리얼 회의록" 01~04 (데모 회의와 회의록)
  5: [
    {
      target: 'minutes-check',
      title: '넵넵이 회의록 초안을 만들어 둬요',
      body: '회의가 끝나면 AI가 정리한 초안이 준비돼요. 고칠 부분만 손보면 돼요.',
      arrow: 'left',
      advance: 'next',
      path: () => `/meetings/${DEMO_MINUTES_MEETING_ID}`,
    },
    {
      target: 'minutes-paper',
      title: '양식에 맞게 채워져 있어요',
      body: '안건별 논의, 결정 사항, 할 일이 회의록 양식대로 정리돼 있어요. 확인하고 필요한 부분만 고쳐요.',
      arrow: 'left',
      advance: 'next',
      path: () => `/meetings/${DEMO_MINUTES_MEETING_ID}/minutes`,
    },
    {
      target: 'minutes-complete',
      title: '작성 완료하면 팀원에게 공유돼요',
      body: '[작성 완료]를 누르면 회의에 참석한 팀원 모두에게 회의록이 공유돼요.',
      arrow: 'right',
      advance: 'next',
      path: () => `/meetings/${DEMO_MINUTES_MEETING_ID}/minutes`,
    },
    {
      target: 'archive-table',
      title: '회의록은 아카이브에 모여요',
      body: '공유된 회의록은 여기 모여요. 폴더별로 보거나 회의명·내용·기간·참석자로 찾을 수 있어요.',
      arrow: 'top',
      advance: 'next',
      path: () => `/workspaces/${DEMO_WORKSPACE_ID}/archive`,
    },
  ],
};
