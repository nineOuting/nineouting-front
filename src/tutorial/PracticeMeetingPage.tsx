import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import autoAwesomeIcon from '../assets/icons/auto-awesome.svg';
import chevronLeftIcon from '../assets/icons/chevron-left.svg';
import panelCloseIcon from '../assets/icons/panel-close.svg';
import stopIcon from '../assets/icons/stop.svg';
import Avatar from '../components/Avatar';
import Button from '../components/Button';
import Icon from '../components/Icon';
import AgendaFocus from '../pages/meeting/room/AgendaFocus';
import AgendaPanel from '../pages/meeting/room/AgendaPanel';
import ChatPanel from '../pages/meeting/room/ChatPanel';
import EndMeetingModal from '../pages/meeting/room/EndMeetingModal';
import RecordingBar from '../pages/meeting/room/RecordingBar';
import { AgendaSuggestion } from '../pages/meeting/room/RoomNotices';
import { buildTermMatcher } from '../pages/meeting/room/termGlossary';
import TranscriptPanel from '../pages/meeting/room/TranscriptPanel';
import styles from '../pages/meeting/MeetingRoomPage.module.css';
import type { DecisionPoint, RoomAgenda, RoomTodo, TranscriptLine } from '../types/meetingRoom';
import { DEMO_PRACTICE_MEETING_ID } from './demoApi';
import { finishTour, moveTour, useTutorialTour } from './tutorialStore';

/**
 * QA 147 튜토리얼 4단계 연습 회의 (피그마 "튜토리얼 연습 회의" 01~08).
 * 실제 회의실 화면의 부품을 그대로 쓰고, 가상의 팀원 대화와 넵넵의 정리를 말풍선 순서에 맞춰 보여 준다. 서버에는 아무것도 보내지 않는다
 */

const SMALL_ICON_SIZE = 16;
const BACK_ICON_SIZE = 24;
const PANEL_ICON_SIZE = 20;
const TICK_MS = 1000;
// 01: 막 시작한 회의 → 02부터: 24분쯤 지난 회의
const START_SECONDS = 12;
const LATER_SECONDS = 24 * 60 + 18;
const PLANNED_MINUTES = 60;
// 01에서 발언이 하나씩 적히는 간격
const LINE_INTERVAL_MS = 1500;
// 04에서 결정이 정리되기까지
const DECIDE_DELAY_MS = 800;

// 말풍선 순서 (tutorialSteps 4단계)
const MARK = { transcript: 0, suggestion: 1, todo: 2, agendas: 3, chatTab: 4, chatAsk: 5, end: 6, endModal: 7 } as const;

const PEOPLE = [
  { userId: 990_000_101, name: '김민지' },
  { userId: 990_000_102, name: '박서윤' },
  { userId: 990_000_103, name: '이도윤' },
  { userId: 990_000_104, name: '최지호' },
];

const LINES: TranscriptLine[] = [
  ['00:00', '이번에는 신규 사용자 유입을 우선으로 보면 좋을 것 같아요. 특히 온보딩 과정에서 이탈하는 구간을 줄이는 게 중요해요.'],
  ['14:22', '그런데 기존 사용자의 이탈도 같이 봐야 하지 않을까요? 신규 유입만 늘리고 기존 사용자가 빠져나가면 의미가 없을 것 같아요.'],
  ['14:22', '그러면 우선순위 데이터를 먼저 확인해요. 신규 유입과 기존 사용자 이탈을 함께 비교해서 어떤 영향이 더 큰지 보려고 해요.'],
  ['14:23', '좋아요. 그 데이터를 기준으로 개선 방향을 정리하면 합의가 빠를 것 같아요.'],
  ['14:24', '온보딩 개선과 함께 기존 사용자 리텐션 캠페인도 같이 검토하면 어떨까요?'],
  ['14:25', '네, 그럼 신규 사용자 온보딩 개선을 우선 진행하는 방향으로 정리할게요.'],
].map(([time, text], index) => ({ seq: index + 1, rev: 1, startMs: index * TICK_MS, time, text }));

// 전사에서 칠하는 용어 (피그마: 온보딩, 우선순위 데이터, 리텐션)
const TERMS = [
  { id: 't-onboarding', term: '온보딩', text: '새 사용자가 서비스에 익숙해지도록 돕는 첫 사용 과정이에요.', firstSeq: 1 },
  { id: 't-priority', term: '우선순위 데이터', text: '무엇을 먼저 할지 정할 때 근거로 보는 숫자예요.', firstSeq: 3 },
  { id: 't-retention', term: '리텐션', text: '사용자가 떠나지 않고 계속 쓰는 정도예요.', firstSeq: 5 },
].map((term) => ({ ...term, name: null, aliases: [], origin: 'AI_EXPLAIN' }));
const termMatcher = buildTermMatcher(TERMS);

const ONBOARDING_DECISION = '온보딩 과정의 이탈 구간 개선을 우선 진행해요.';
const point = (id: string, title: string, status: DecisionPoint['status'], summary?: string): DecisionPoint => ({
  id,
  title,
  status,
  summary,
  evidenceSeqs: [],
});
const agenda = (id: string, title: string, status: RoomAgenda['status'], decisionPoints: DecisionPoint[]): RoomAgenda => ({
  id,
  title,
  status,
  decisionPoints,
  summary: [],
  todos: [],
  opinions: [],
  openIssues: [],
});

const CURRENT_AGENDA_ID = 'a2';
const RETENTION_TODO_ID = 'td2';

/** 01 막 시작한 회의: 아직 정리된 것이 없다 */
function startAgendas(): RoomAgenda[] {
  return [
    agenda('a1', '신규 사용자 온보딩 개선', 'notStarted', [point('d11', '온보딩 개선 여부', 'notDiscussed')]),
    agenda(CURRENT_AGENDA_ID, '서비스 개선 방향 논의', 'discussing', [
      point('d21', '개선 우선순위 지표 확정', 'notDiscussed'),
      point('d22', '리텐션 캠페인 병행 여부', 'notDiscussed'),
      point('d23', '신규 사용자 온보딩 개선', 'notDiscussed'),
      point('d24', '출시 일정 조율', 'notDiscussed'),
      point('d25', '기존 사용자 이탈률 함께 검토', 'notDiscussed'),
    ]),
    agenda('a3', '예산 및 리소스 검토', 'notStarted', [point('d31', '예산 범위 정하기', 'notDiscussed')]),
    agenda('a4', '핵심 기능 우선순위', 'notStarted', [point('d41', '우선순위 정하기', 'notDiscussed')]),
  ];
}

/** 02~08 24분쯤 지난 회의 (피그마 02 안건 제안 화면) */
function laterAgendas(): RoomAgenda[] {
  const todos: RoomTodo[] = [
    { id: 'td1', task: '온보딩 이탈 구간 분석', assignee: '김민지', assigneeUserId: PEOPLE[0].userId, assigneeStatus: 'MATCHED', due: '11/14(금)', edited: true },
    { id: RETENTION_TODO_ID, task: '리텐션 캠페인 초안 작성' },
    { id: 'td3', task: '개선 지표 후보 3개 정리' },
  ];
  return [
    agenda('a1', '신규 사용자 온보딩 개선', 'decided', [point('d11', '온보딩 개선 여부', 'decided', ONBOARDING_DECISION)]),
    {
      ...agenda(CURRENT_AGENDA_ID, '서비스 개선 방향 논의', 'discussing', [
        point('d21', '개선 우선순위 지표 확정', 'notDiscussed'),
        point('d22', '리텐션 캠페인 병행 여부', 'notDiscussed'),
        point('d23', '신규 사용자 온보딩 개선', 'decided', ONBOARDING_DECISION),
        point('d24', '출시 일정 조율', 'undecided'),
        point('d25', '기존 사용자 이탈률 함께 검토', 'notDiscussed'),
      ]),
      opinions: [
        '신규 유입만 늘고 기존 사용자가 빠지면 의미가 없어요. 기존 사용자 이탈도 함께 보고, 리텐션 캠페인도 같이 검토해요.',
        '신규 사용자 유입을 우선으로 보고, 특히 온보딩에서 이탈하는 구간을 줄여야 해요.',
        '우선순위 데이터를 먼저 확인해서, 신규 유입과 기존 이탈 중 영향이 큰 쪽을 기준으로 개선 방향을 정해요.',
      ],
      openIssues: [
        '기존 사용자 이탈도 함께 봐야 한다는 의견은 아직 결론이 나지 않았어요.',
        '리텐션 캠페인을 같이 검토하자는 제안에는 아직 답이 없어요.',
      ],
      todos,
    },
    agenda('a3', '예산 및 리소스 검토', 'undecided', [point('d31', '예산 범위 정하기', 'undecided')]),
    agenda('a4', '핵심 기능 우선순위', 'notStarted', [point('d41', '우선순위 정하기', 'notDiscussed')]),
  ];
}

// 08 남은 안건 고르기 (피그마 그대로)
const LEFTOVER: RoomAgenda[] = [
  { ...agenda('l1', '출시 일정 조율', 'undecided', []), summary: ['담당 부서 확인 후 결정'] },
  agenda('l2', '기존 사용자 이탈률 함께 검토', 'notStarted', []),
];

const SUGGESTION = { title: '온보딩 튜토리얼 영상 제작', description: '14:27부터 · "튜토리얼 영상을 따로 만들면 어떨까요?"' };
const CHAT_SUGGESTIONS = ['방금 5분 요약해 줘', '지금까지 결정된 거 알려 줘'];
const KPI_CARD = { id: 'kpi', title: 'KPI', text: '목표를 얼마나 이뤘는지 보는 핵심 숫자예요.', spokenAt: '14:33', isNew: true };
const KPI_AT = Date.now();

/** 공용 부품 안의 요소에 말풍선 대상 표시를 단다 (제안 창, 할 일 줄, 넵넵 AI 추천 질문) */
function markTargets(root: HTMLElement) {
  const mark = (element: Element | null | undefined, name: string) => {
    if (element && element.getAttribute('data-tutorial') !== name) {
      element.setAttribute('data-tutorial', name);
    }
  };
  mark(root.querySelector('[aria-labelledby="agenda-suggestion-title"]'), 'practice-suggestion');
  mark(root.querySelector('[aria-label^="리텐션 캠페인 초안 작성 담당자"]')?.closest('li'), 'practice-todo');
  mark(root.querySelector('[data-gtm="nn_helper_suggestion"]')?.parentElement, 'practice-chat-suggestions');
  // 피그마 04: 패널 머리와 진행 막대는 빼고 안건 목록만
  mark(root.querySelector('[aria-labelledby="agenda-status-title"] ol'), 'practice-agendas');
}

export default function PracticeMeetingPage() {
  const navigate = useNavigate();
  const tour = useTutorialTour();
  const index = tour?.step === 4 ? tour.index : null;
  const rootRef = useRef<HTMLDivElement>(null);
  const [lineCount, setLineCount] = useState(0);
  const [agendas, setAgendas] = useState(startAgendas);
  const [elapsedSeconds, setElapsedSeconds] = useState(START_SECONDS);
  const [isPaused, setIsPaused] = useState(false);
  const [sideTab, setSideTab] = useState<'transcript' | 'chat'>('transcript');
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [isSuggestionOpen, setIsSuggestionOpen] = useState(false);
  // 제안 창이 30초가 지나 닫히면 다시 띄운다 (말풍선이 가리키고 있어서)
  const [suggestionKey, setSuggestionKey] = useState(0);
  const isLater = lineCount >= LINES.length;

  const showLater = useCallback(() => {
    setLineCount(LINES.length);
    setAgendas((prev) => (prev[0].status === 'decided' ? prev : laterAgendas()));
    setElapsedSeconds((prev) => Math.max(prev, LATER_SECONDS));
  }, []);

  // 01: 가상의 팀원 대화가 한 줄씩 적히고, 다 적히면 넵넵이 정리한 화면이 된다
  useEffect(() => {
    if (index !== MARK.transcript || isLater) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      if (lineCount + 1 >= LINES.length) {
        showLater();
      } else {
        setLineCount(lineCount + 1);
      }
    }, LINE_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [index, isLater, lineCount, showLater]);

  // 말풍선이 바뀔 때마다 그 장면을 만든다
  useEffect(() => {
    if (index === null || index === MARK.transcript) {
      return undefined;
    }
    showLater();
    if (index === MARK.suggestion) {
      setIsSuggestionOpen(true);
    }
    if (index === MARK.todo) {
      // 03: 넵넵이 담당자와 기한을 찾아 보라색 칩(AI 추정)으로 붙인다
      setAgendas((prev) =>
        prev.map((item) => ({
          ...item,
          todos: item.todos.map((todo) =>
            todo.id === RETENTION_TODO_ID && !todo.edited
              ? { ...todo, assignee: '김민지', assigneeUserId: PEOPLE[0].userId, assigneeStatus: 'MATCHED', due: '11/14(금)' }
              : todo,
          ),
        })),
      );
    }
    if (index === MARK.agendas) {
      // 04: 결정이 정리되면 반짝 표시된다 (QA 165)
      const timer = window.setTimeout(() => {
        setAgendas((prev) =>
          prev.map((item) => ({
            ...item,
            decisionPoints: item.decisionPoints.map((decision) =>
              decision.id === 'd21'
                ? { ...decision, status: 'decided', summary: '우선순위 데이터를 기준으로 개선 방향을 정해요.' }
                : decision,
            ),
          })),
        );
      }, DECIDE_DELAY_MS);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [index, showLater]);

  useEffect(() => {
    if (isPaused) {
      return undefined;
    }
    const timer = window.setInterval(() => setElapsedSeconds((prev) => prev + 1), TICK_MS);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) {
      return undefined;
    }
    markTargets(root);
    const observer = new MutationObserver(() => markTargets(root));
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // 튜토리얼 밖에서 이 주소로 오면 (새로 고침 등) 홈으로
  if (index === null) {
    return <Navigate to="/home" replace />;
  }

  const currentAgenda = agendas.find(({ id }) => id === CURRENT_AGENDA_ID);
  const hasNewTerm = index >= MARK.chatTab && sideTab !== 'chat';
  const people = PEOPLE.map(({ userId, name }) => ({ userId, name }));

  const finishPractice = () => {
    navigate('/home');
    finishTour();
  };

  return (
    <div ref={rootRef} className={styles.page}>
      <header className={styles.topBar}>
        <div className={styles.topLeft}>
          <button type="button" className={styles.iconButton} aria-label="뒤로 가기" onClick={() => undefined}>
            <Icon src={chevronLeftIcon} size={BACK_ICON_SIZE} />
          </button>
          <h1 className={styles.title}>연습 회의 · 넵넵 팀 주간 회의</h1>
          <span className={styles.avatars} aria-label={`참여자 ${PEOPLE.length}명`}>
            {PEOPLE.map((person) => (
              <Avatar key={person.userId} url={null} alt={person.name} className={styles.avatar} />
            ))}
          </span>
        </div>
        <div className={styles.topRight}>
          <Button size="md" data-tutorial="practice-end" onClick={() => moveTour(MARK.endModal)}>
            <Icon src={stopIcon} size={SMALL_ICON_SIZE} />
            회의 끝내기
          </Button>
        </div>
      </header>

      <div className={styles.body}>
        <aside className={styles.agendaNav}>
          <AgendaPanel
            agendas={agendas}
            focusedAgendaId={CURRENT_AGENDA_ID}
            currentAgendaId={CURRENT_AGENDA_ID}
            canEdit
            onSelect={() => undefined}
            onSelectDecision={() => undefined}
            onSaveDecision={() => undefined}
            onChangeDecisionStatus={() => undefined}
            onAddDecision={async () => false}
            onAdd={() => undefined}
          />
        </aside>

        <main className={styles.board}>
          <div className={styles.boardContent}>
            <AgendaFocus
              agenda={isLater ? currentAgenda : { ...agenda(CURRENT_AGENDA_ID, '서비스 개선 방향 논의', 'discussing', []) }}
              isCurrent
              isAiAvailable
              timing={isLater ? { since: '14:12', minutes: 12 } : undefined}
              canEdit
              onSaveTodo={(todo) =>
                // 칩을 누르면 넵넵이 찾은 담당자와 기한을 확정한다
                setAgendas((prev) =>
                  prev.map((item) => ({
                    ...item,
                    todos: item.todos.map((each) => (each.id === todo.id ? { ...each, edited: true } : each)),
                  })),
                )
              }
              todoPeople={{ attendees: people, members: [] }}
              isPanelOpen={isPanelOpen}
              onOpenPanel={() => setIsPanelOpen(true)}
            />
          </div>
        </main>

        {isPanelOpen && (
          <aside
            className={sideTab === 'transcript' ? `${styles.sidePanel} ${styles.sidePanelTranscript}` : styles.sidePanel}
            aria-label={sideTab === 'chat' ? '넵넵 AI' : '실시간 전사'}
            data-tutorial="practice-transcript"
          >
            <div className={styles.panelHeader}>
              <div className={styles.tabs} role="tablist">
                {(['transcript', 'chat'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={sideTab === tab}
                    className={[styles.tab, sideTab === tab ? styles.tabActive : ''].filter(Boolean).join(' ')}
                    data-tutorial={tab === 'chat' ? 'practice-chat-tab' : undefined}
                    onClick={() => setSideTab(tab)}
                  >
                    {tab === 'chat' && <Icon src={autoAwesomeIcon} size={PANEL_ICON_SIZE} />}
                    {tab === 'chat' ? '넵넵 AI' : '실시간 전사'}
                    {tab === 'chat' && hasNewTerm && <span className={styles.tabDot} aria-hidden="true" />}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={styles.panelClose}
                aria-label="실시간 전사, 넵넵 AI 닫기"
                onClick={() => setIsPanelOpen(false)}
              >
                <Icon src={panelCloseIcon} size={PANEL_ICON_SIZE} />
              </button>
            </div>
            <div className={sideTab === 'transcript' ? `${styles.panelBody} ${styles.panelBodyTranscript}` : styles.panelBody}>
              {sideTab === 'chat' ? (
                <ChatPanel
                  meetingId={DEMO_PRACTICE_MEETING_ID}
                  canAsk
                  suggestions={CHAT_SUGGESTIONS}
                  termCards={index >= MARK.chatTab ? [{ ...KPI_CARD, arrivedAt: KPI_AT, at: 0 }] : []}
                  now={KPI_AT}
                />
              ) : (
                <TranscriptPanel
                  lines={LINES.slice(0, lineCount)}
                  canEdit={false}
                  onEdit={() => undefined}
                  termMatcher={termMatcher}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      <RecordingBar
        elapsedSeconds={elapsedSeconds}
        plannedMinutes={PLANNED_MINUTES}
        isPaused={isPaused}
        isFinished={false}
        onTogglePause={() => setIsPaused((prev) => !prev)}
      />

      {isSuggestionOpen && (
        <AgendaSuggestion
          key={suggestionKey}
          suggestion={SUGGESTION}
          onIgnore={() => setIsSuggestionOpen(false)}
          onExpire={() => setSuggestionKey((prev) => prev + 1)}
          onRegister={() => {
            // 연습이라 안건 추가 창 없이 바로 안건 목록에 더한다
            setIsSuggestionOpen(false);
            setAgendas((prev) =>
              prev.some(({ id }) => id === 'a5')
                ? prev
                : [...prev, { ...agenda('a5', SUGGESTION.title, 'notStarted', []), addedDuringMeeting: true }],
            );
          }}
        />
      )}

      {index === MARK.endModal && (
        <div data-tutorial="practice-end-modal">
          <EndMeetingModal
            step="leftover"
            leftover={LEFTOVER}
            templateName={null}
            isBusy={false}
            onContinue={() => moveTour(MARK.end)}
            onCarryOver={finishPractice}
            onFinish={finishPractice}
          />
        </div>
      )}
    </div>
  );
}
