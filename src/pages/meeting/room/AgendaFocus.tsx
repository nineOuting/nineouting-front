import doneCharacter from '../../../assets/characters/done.svg';
import emptyCharacter from '../../../assets/characters/empty.svg';
import panelIcon from '../../../assets/icons/panel-close.svg';
import refreshIcon from '../../../assets/icons/refresh.svg';
import AiNoticeLabel from '../../../components/AiNoticeLabel';
import EmptyState from '../../../components/EmptyState';
import Icon from '../../../components/Icon';
import type { AgendaStatus, RoomAgenda, RoomTodo } from '../../../types/meetingRoom';
import AddTodo from './AddTodo';
import TodoList, { type AssigneePeople, type TodoChange } from './TodoList';
import styles from './AgendaFocus.module.css';

/** QA 157 디자인 EmptyState size=md 캐릭터 120 */
const EMPTY_CHARACTER_SIZE = 120;
const ICON_SIZE = 16;
const PANEL_ICON_SIZE = 20;

const AGENDA_STATUS_LABELS: Record<AgendaStatus, string> = {
  decided: '결정된 안건',
  discussing: '지금 논의 중',
  undecided: '미결 안건',
  notStarted: '아직 논의 전',
  decisionCheck: '결정 확인 필요',
  // QA 161 결정할 사항이 없는 안건은 상태를 보이지 않는다
  none: '',
};

/** 안건을 언제부터 얼마나 논의했는지 (전사 줄의 안건 분류로 계산) */
export interface AgendaTiming {
  /** 14:12 */
  since: string;
  minutes: number;
}

interface AgendaFocusProps {
  agenda?: RoomAgenda;
  /** 회의에 안건이 하나도 없다 (QA 157 안건 없이 시작) */
  hasNoAgenda?: boolean;
  isCurrent: boolean;
  isAiAvailable: boolean;
  timing?: AgendaTiming;
  canEdit: boolean;
  onSaveTodo: (todo: RoomTodo, change: TodoChange) => void;
  /** QA 163 회의록 작성자가 회의 중 할 일을 직접 더한다 (근거 발언 없음). 연습 회의는 넘기지 않는다 */
  onAddTodo?: (task: string) => void;
  /** 할 일 담당자 선택 창 목록 (회의 참석자 → 워크스페이스 멤버) */
  todoPeople?: AssigneePeople;
  /** 오른쪽 전사, 넵넵 AI 패널이 닫혀 있으면 요약 머리 오른쪽 끝에 다시 여는 버튼을 둔다 */
  isPanelOpen: boolean;
  onOpenPanel: () => void;
}

/**
 * 디자인 QA 163 회의 중 화면 개선 SummaryPane (12/13): 머리(이 안건 요약 · AI 안내), 지금 논의 중 칩과 안건 제목,
 * 주요 의견, 합의되지 않은 의견, 할 일. 결정할 사항은 왼쪽 안건 패널로 옮겼다 (QA 158)
 */
export default function AgendaFocus({
  agenda,
  hasNoAgenda,
  isCurrent,
  isAiAvailable,
  timing,
  canEdit,
  onSaveTodo,
  onAddTodo,
  todoPeople,
  isPanelOpen,
  onOpenPanel,
}: AgendaFocusProps) {
  const hasOpinions = Boolean(agenda && (agenda.opinions.length > 0 || agenda.openIssues.length > 0));
  const hasSummary = Boolean(agenda && agenda.summary.length > 0) || hasOpinions;

  const body = () => {
    if (!agenda && hasNoAgenda) {
      // QA 157 디자인 "회의 중 · 안건 없이 시작": 가운데 빈 상태
      return (
        <EmptyState
          className={styles.summaryEmpty}
          character={doneCharacter}
          characterSize={EMPTY_CHARACTER_SIZE}
          title="안건을 등록하면 요약이 시작돼요"
          description="논의 내용을 실시간으로 정리해 드려요."
        />
      );
    }
    if (!agenda) {
      return (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>안건을 골라 주세요</p>
          <p className={styles.emptyText}>왼쪽 목록에서 안건을 누르면 결정할 사항과 요약을 볼 수 있어요</p>
        </div>
      );
    }
    const chipText = [
      isCurrent ? '지금 논의 중' : AGENDA_STATUS_LABELS[agenda.status],
      timing && (isCurrent ? `${timing.minutes}분째` : `${timing.since}부터 ${timing.minutes}분 논의`),
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <div className={styles.reading}>
        <div className={styles.context}>
          {chipText && (
            <p className={[styles.agendaChip, isCurrent ? styles.agendaChipLive : ''].filter(Boolean).join(' ')}>
              {isCurrent && <span className={styles.liveDot} aria-hidden="true" />}
              {chipText}
            </p>
          )}
          <h1 className={styles.agendaTitle}>{agenda.title}</h1>
        </div>

        {hasOpinions ? (
          <>
            {agenda.opinions.length > 0 && (
              <section className={styles.opinions}>
                <h2 className={`${styles.opinionTab} ${styles.opinionTabMain}`}>주요 의견</h2>
                <ul className={`${styles.opinionCard} ${styles.opinionCardMain}`}>
                  {agenda.opinions.map((opinion) => (
                    <li key={opinion}>{opinion}</li>
                  ))}
                </ul>
              </section>
            )}
            {agenda.openIssues.length > 0 && (
              <section className={styles.opinions}>
                <h2 className={`${styles.opinionTab} ${styles.opinionTabOpen}`}>합의되지 않은 의견</h2>
                <ul className={`${styles.opinionCard} ${styles.opinionCardOpen}`}>
                  {agenda.openIssues.map((issue) => (
                    <li key={issue}>{issue}</li>
                  ))}
                </ul>
              </section>
            )}
          </>
        ) : agenda.addedDuringMeeting && !hasSummary ? (
          // QA 157 회의 중에 막 등록한 안건은 "안건을 등록했어요"
          <EmptyState
            className={styles.summaryEmpty}
            character={doneCharacter}
            characterSize={EMPTY_CHARACTER_SIZE}
            title="안건을 등록했어요"
            description="회의가 이어지면 논의 내용을 이곳에 정리해 드려요."
          />
        ) : (
          // MSG-024. 디자인 07 Live_01 EmptyState
          <EmptyState
            className={styles.summaryEmpty}
            character={emptyCharacter}
            title="아직 논의 내용이 없어요"
            description="회의 발언이 시작되면 이곳에서 논의 흐름과 주요 의견을 확인할 수 있어요"
          />
        )}

        {/* 디자인 07 Live_01: 요약도 할 일도 없으면 할 일 칸을 숨긴다 */}
        {(hasSummary || agenda.todos.length > 0) && (
          <section className={styles.todos}>
            <h2 className={styles.todoHead}>
              할 일 <span className={styles.todoCount}>{agenda.todos.length}</span>
            </h2>
            {agenda.todos.length > 0 ? (
              <TodoList variant="bullet" todos={agenda.todos} onSave={canEdit ? onSaveTodo : undefined} people={todoPeople} />
            ) : (
              <p className={styles.todoEmpty}>회의에서 할 일이 나오면 담당자·기한과 함께 여기에 모여요</p>
            )}
            {canEdit && onAddTodo && <AddTodo onAdd={onAddTodo} />}
          </section>
        )}
      </div>
    );
  };

  return (
    <div className={styles.pane}>
      <div className={styles.header}>
        <h2 id="live-summary-title" className={styles.headerTitle}>
          이 안건 요약
        </h2>
        {isAiAvailable ? (
          // 지금 논의 중인 안건, 또는 정리된 요약이 있는 안건이면 보인다 (SCRUM-365)
          (isCurrent || hasSummary) && <span className={styles.headerMeta}>· AI가 정리 중</span>
        ) : (
          <span className={styles.aiPausedChip}>
            <Icon src={refreshIcon} size={ICON_SIZE - 4} />
            AI 일시 중단 · 이전 내용까지 정리됨
          </span>
        )}
        <span className={styles.spacer} />
        <AiNoticeLabel variant="chip" />
        {!isPanelOpen && (
          // 디자인 Live_02 전사 패널 닫힘: 요약 머리 오른쪽 끝 버튼으로 다시 연다
          <button type="button" className={styles.openPanel} aria-label="실시간 전사, 넵넵 AI 열기" onClick={onOpenPanel}>
            <Icon src={panelIcon} size={PANEL_ICON_SIZE} />
          </button>
        )}
      </div>
      <div className={styles.body}>{body()}</div>
    </div>
  );
}
