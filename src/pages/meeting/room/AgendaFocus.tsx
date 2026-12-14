import { useCallback, useRef, useState, type ReactNode } from 'react';
import doneCharacter from '../../../assets/characters/done.svg';
import emptyCharacter from '../../../assets/characters/empty.svg';
import type { DecisionStatusEdit } from '../../../api/meeting';
import addIcon from '../../../assets/icons/add-sm.svg';
import aiIcon from '../../../assets/icons/ai-summary.svg';
import checkIcon from '../../../assets/icons/check.svg';
import editIcon from '../../../assets/icons/edit.svg';
import evidenceIcon from '../../../assets/icons/evidence.svg';
import moreIcon from '../../../assets/icons/more-vert.svg';
import pauseIcon from '../../../assets/icons/pause.svg';
import refreshIcon from '../../../assets/icons/refresh.svg';
import todoIcon from '../../../assets/icons/todo.svg';
import AiNoticeLabel from '../../../components/AiNoticeLabel';
import EmptyState from '../../../components/EmptyState';
import Icon from '../../../components/Icon';
import type { AgendaStatus, DecisionPoint, RoomAgenda, RoomTodo } from '../../../types/meetingRoom';
import ActionMenu from '../../workspace/ActionMenu';
import TodoList, { type AssigneePeople, type TodoChange } from './TodoList';
import styles from './AgendaFocus.module.css';

/** QA 157 디자인 EmptyState size=md 캐릭터 120 */
const EMPTY_CHARACTER_SIZE = 120;

const ICON_SIZE = 16;
// MSG-030
const EMPTY_SUMMARY_MESSAGE = '결정 내용을 입력해 주세요.';

const AGENDA_STATUS_LABELS: Record<AgendaStatus, string> = {
  decided: '결정된 안건',
  discussing: '지금 논의 중',
  undecided: '미결 안건',
  notStarted: '아직 논의 전',
  decisionCheck: '결정 확인 필요',
};

/** 안건을 언제부터 얼마나 논의했는지 (전사 줄의 안건 분류로 계산) */
export interface AgendaTiming {
  /** 14:12 */
  since: string;
  minutes: number;
}

type CardState = DecisionPoint['status'] | 'discussing';

// 사용자가 결정으로 정했는데 내용이 없을 때 ai-service가 넣는 고정 문구 (agenda-status-contract 7.5)
const PLACEHOLDER_DECISION_TEXT = '직접 결정으로 표시했어요. 결정 내용을 적어 주세요';

interface DecisionCardProps {
  decision: DecisionPoint;
  state: CardState;
  discussingMinutes?: number;
  isPaused: boolean;
  isSelected: boolean;
  canEdit: boolean;
  onSelect: () => void;
  /** confirmed: [결정으로 확정하기]로 연 칸에서 저장함 (QA 131) */
  onSave: (summary: string, confirmed: boolean) => void;
  onChangeStatus: (status: DecisionStatusEdit) => void;
}

/**
 * 디자인 Version02 DecisionCard: 결정(초록), 지금 이야기 중(보라), 미결(주황), 논의 전(점선).
 * 회의록 작성자는 ⋮ 메뉴로 결정 확정·결정 내용 수정·근거 보기를 하고, 수정은 카드 안에서 바로 한다 (REQ-124~126)
 */
function DecisionCard({
  decision,
  state,
  discussingMinutes,
  isPaused,
  isSelected,
  canEdit,
  onSelect,
  onSave,
  onChangeStatus,
}: DecisionCardProps) {
  const [draft, setDraft] = useState<string | null>(null);
  // QA 131 미결·논의 전 사항을 결정으로 확정할 때는 결정 내용부터 적고, 저장하면 내용과 상태를 같이 보낸다
  const [isConfirming, setIsConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuAnchorRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setIsMenuOpen(false), []);
  const isEditing = draft !== null;

  const save = () => {
    if (draft === null) {
      return;
    }
    if (!draft.trim()) {
      setError(EMPTY_SUMMARY_MESSAGE);
      return;
    }
    // 저장하면 결정 내용과 함께 상태도 결정으로 보낸다 (MeetingRoomPage saveDecision)
    onSave(draft.trim(), isConfirming);
    setDraft(null);
    setIsConfirming(false);
    setError(undefined);
  };

  const cancel = () => {
    setDraft(null);
    setIsConfirming(false);
    setError(undefined);
  };

  /** 결정 내용 칸을 연다. 서버의 고정 문구("직접 결정으로 표시했어요…")는 내용이 아니라 빈칸으로 둔다 */
  const openEditor = (confirm: boolean) => {
    const current = decision.summary ?? '';
    setDraft(current === PLACEHOLDER_DECISION_TEXT ? '' : current);
    setIsConfirming(confirm);
  };

  if (isEditing) {
    // 디자인 Live_11 결정 내용 수정: 카드가 펼쳐져 결정할 사항과 결정 내용을 보여 준다
    return (
      <li className={`${styles.decision} ${styles.editingCard}`}>
        <p className={styles.editHeading}>{isConfirming ? '결정으로 확정하기' : '결정 내용 수정'}</p>
        <label className={styles.editField}>
          <span className={styles.editLabel}>결정할 사항</span>
          <input className={styles.input} value={decision.title} readOnly />
        </label>
        <label className={styles.editField}>
          <span className={styles.editLabel}>결정 내용</span>
          <input
            className={`${styles.input} ${styles.inputFocus}`}
            value={draft}
            placeholder="정한 내용을 한 줄로 적어 주세요"
            autoFocus
            onChange={(event) => {
              setDraft(event.target.value);
              setError(undefined);
            }}
            onKeyDown={(event) => {
              // 한글 조합 중 Enter는 글자를 끝내는 것이라 저장하지 않는다
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                save();
              } else if (event.key === 'Escape') {
                cancel();
              }
            }}
          />
        </label>
        {error && <p className={styles.error}>{error}</p>}
        <div className={styles.editFooter}>
          <span className={styles.editNote}>수정하면 참석자 화면과 회의록에 바로 반영돼요</span>
          <button type="button" className={styles.textButton} onClick={cancel}>
            취소
          </button>
          <button type="button" className={styles.smallSecondary} onClick={save}>
            {isConfirming ? '확정' : '저장'}
          </button>
        </div>
      </li>
    );
  }

  const caption =
    state === 'discussing'
      ? isPaused
        ? '일시정지 중 · 다시 시작하면 이어서 정리해요'
        : ['지금 이야기하고 있어요', discussingMinutes !== undefined ? `${discussingMinutes}분째` : ''].filter(Boolean).join(' · ')
      : state === 'undecided'
        ? ['미결', decision.summary].filter(Boolean).join(' · ')
        : state === 'decided'
          ? decision.needsCheck
            ? (
                // QA 130 결정인데 확인 필요(뒤집는 말이 새로 나옴 등, agenda-status-contract 7.6): 결정 내용은 그대로 두고 표시만 덧붙인다
                <>
                  {decision.summary && `${decision.summary} · `}
                  <span className={styles.needsCheck}>확인 필요</span>
                </>
              )
            : decision.summary
          : state === 'decisionCheck' || decision.needsCheck
            ? '결정인지 확인해 주세요'
            : undefined;

  const menuItems = [
    state === 'decided'
      ? { label: '미결로 되돌리기', icon: pauseIcon, onSelect: () => onChangeStatus('UNDECIDED'), gtm: 'nn_decision_undecide' }
      : {
          label: '결정으로 확정하기',
          icon: checkIcon,
          // QA 131 AI가 결정 확인 필요로 본 사항은 결정 후보 문장이 있어 바로 확정한다. 그 밖(미결·논의 전)은 서버가 내용을
          // 고정 문구로 바꾸므로(agenda-status-contract 7.5) 결정 내용부터 적게 한다
          onSelect: () => (decision.status === 'decisionCheck' ? onChangeStatus('DECIDED') : openEditor(true)),
          gtm: 'nn_decision_confirm',
        },
    { label: '결정 내용 수정하기', icon: editIcon, onSelect: () => openEditor(false), gtm: 'nn_decision_edit' },
    { label: '근거 발언 보기', icon: evidenceIcon, onSelect: onSelect, gtm: 'nn_decision_evidence' },
    // 디자인 07 상태 모음 11/25 (MSG-131): 직접 정한 결정에만 [AI에게 다시 맡기기]. 누르면 AI가 다시 판단한다
    ...(decision.statusEdited ? [{ label: 'AI에게 다시 맡기기', icon: aiIcon, onSelect: () => onChangeStatus('AUTO'), gtm: 'nn_decision_revert_ai' }] : []),
  ];

  return (
    <li className={[styles.decision, styles[state], isSelected ? styles.selected : ''].filter(Boolean).join(' ')}>
      <button type="button" className={styles.decisionMain} aria-pressed={isSelected} onClick={onSelect} data-gtm="nn_decision_card">
        <span className={styles.statusIcon} aria-hidden="true">
          {state === 'decided' && <Icon src={checkIcon} size={ICON_SIZE} />}
          {(state === 'undecided' || state === 'decisionCheck') && <Icon src={pauseIcon} size={ICON_SIZE - 4} />}
          {state === 'discussing' && <span className={styles.radioDot} />}
        </span>
        <span className={styles.decisionTexts}>
          <span className={styles.decisionTitle}>{decision.title}</span>
          {caption && <span className={styles.decisionCaption}>{caption}</span>}
        </span>
      </button>
      {canEdit && (
        <div className={styles.decisionActions}>
          <button
            ref={menuAnchorRef}
            type="button"
            className={[styles.moreButton, isMenuOpen ? styles.moreButtonActive : ''].filter(Boolean).join(' ')}
            aria-label={`${decision.title} 메뉴`}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            <Icon src={moreIcon} size={ICON_SIZE} />
          </button>
          {isMenuOpen && (
            <ActionMenu
              label={`${decision.title} 메뉴`}
              anchorRef={menuAnchorRef}
              className={styles.cardMenu}
              items={menuItems.map((item) => ({
                ...item,
                onSelect: () => {
                  closeMenu();
                  item.onSelect();
                },
              }))}
              onClose={closeMenu}
            />
          )}
        </div>
      )}
    </li>
  );
}

const DECISION_MAX_COUNT = 5;
const DECISION_MAX_LENGTH = 200;

/** 회의 중 결정할 사항 더하기: 목록 끝에 결정 내용 수정과 같은 모양의 카드가 열린다 */
function NewDecisionCard({ onAdd, onClose }: { onAdd: (content: string) => Promise<boolean>; onClose: () => void }) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    const content = draft.trim();
    if (!content) {
      setError('결정할 사항을 입력해 주세요');
      return;
    }
    if (content.length > DECISION_MAX_LENGTH) {
      setError('결정할 사항은 200자 이하로 입력해 주세요');
      return;
    }
    setIsSaving(true);
    const isAdded = await onAdd(content);
    setIsSaving(false);
    if (isAdded) {
      onClose();
    }
  };

  return (
    <li className={`${styles.decision} ${styles.editingCard}`}>
      {/* 디자인 체크 2026-11-19: 더하는 카드도 수정 카드와 같은 제목 */}
      <p className={styles.editHeading}>결정할 사항 추가</p>
      <label className={styles.editField}>
        <span className={styles.editLabel}>결정할 사항</span>
        <input
          className={`${styles.input} ${styles.inputFocus}`}
          value={draft}
          placeholder="이 안건에서 정해야 할 것을 한 줄로 적어 주세요"
          maxLength={DECISION_MAX_LENGTH}
          autoFocus
          onChange={(event) => {
            setDraft(event.target.value);
            setError(undefined);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              void save();
            } else if (event.key === 'Escape') {
              onClose();
            }
          }}
        />
      </label>
      {error && <p className={styles.error}>{error}</p>}
      <div className={styles.editFooter}>
        <span className={styles.editNote}>추가하면 참석자 화면에 바로 보이고 AI가 함께 정리해요</span>
        <button type="button" className={styles.textButton} onClick={onClose}>
          취소
        </button>
        <button type="button" className={styles.smallSecondary} disabled={isSaving} onClick={() => void save()}>
          추가
        </button>
      </div>
    </li>
  );
}

interface AgendaFocusProps {
  agenda?: RoomAgenda;
  /** 회의에 안건이 하나도 없다 (QA 157 안건 없이 시작) */
  hasNoAgenda?: boolean;
  isCurrent: boolean;
  isPaused: boolean;
  isAiAvailable: boolean;
  timing?: AgendaTiming;
  selectedDecisionId?: string;
  canEdit: boolean;
  /** REQ-172 AI 결과 안내 줄 */
  notice?: ReactNode;
  onSelectDecision: (decisionId: string | undefined) => void;
  onSaveDecision: (decisionId: string, summary: string, confirmed: boolean) => void;
  onChangeDecisionStatus: (decisionId: string, status: DecisionStatusEdit) => void;
  /** 결정할 사항 더하기 (안건당 5개까지). 성공하면 true */
  onAddDecision?: (content: string) => Promise<boolean>;
  onSaveTodo: (todo: RoomTodo, change: TodoChange) => void;
  /** 완료로 체크한 할 일 항목 번호 */
  doneTodoIds?: string[];
  /** 할 일 완료 체크 (회의록 작성자, 진행 중) */
  onToggleTodo?: (todo: RoomTodo, done: boolean) => void;
  /** 할 일 담당자 선택 창 목록 (회의 참석자 → 워크스페이스 멤버) */
  todoPeople?: AssigneePeople;
}

/** 디자인 Version02 Live 가운데: 고른 안건의 결정할 사항, 이 안건 요약(주요 의견·합의되지 않은 부분), 할 일 */
export default function AgendaFocus({
  agenda,
  hasNoAgenda,
  isCurrent,
  isPaused,
  isAiAvailable,
  timing,
  selectedDecisionId,
  canEdit,
  notice,
  onSelectDecision,
  onSaveDecision,
  onChangeDecisionStatus,
  onAddDecision,
  onSaveTodo,
  doneTodoIds,
  onToggleTodo,
  todoPeople,
}: AgendaFocusProps) {
  // 안건을 바꾸면 열려 있던 추가 칸을 닫는다
  const [addingAgendaId, setAddingAgendaId] = useState<string>();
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

  const decided = agenda.decisionPoints.filter(({ status }) => status === 'decided').length;
  const undecided = agenda.decisionPoints.filter(({ status }) => status === 'undecided').length;
  const hasSummary = agenda.summary.length > 0 || agenda.opinions.length > 0 || agenda.openIssues.length > 0;
  // 지금 논의 중인 안건이면 아직 정하지 않은 첫 결정할 사항을 "지금 이야기하고 있어요"로 보여 준다
  const discussingId = isCurrent ? agenda.decisionPoints.find(({ status }) => status === 'notDiscussed')?.id : undefined;

  return (
    <div className={styles.focus}>
      <div className={styles.head}>
        <p className={[styles.state, isCurrent ? styles.stateLive : ''].filter(Boolean).join(' ')}>
          {isCurrent && <span className={styles.liveDot} aria-hidden="true" />}
          {isCurrent ? '지금 논의 중' : AGENDA_STATUS_LABELS[agenda.status]}
          {timing && (
            <span className={styles.timing}>
              · {timing.since}부터 {timing.minutes}분{isCurrent ? '째' : ' 논의'}
            </span>
          )}
        </p>
        {/* 디자인 07 회의 중 (11/27): 결정 근거 창 아래 안내 줄 대신 안건 머리에 하나만 */}
        <AiNoticeLabel variant="chip" />
        <h1 className={styles.title}>{agenda.title}</h1>
      </div>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 className={styles.sectionTitle}>결정할 사항</h2>
          <span className={styles.sectionMeta}>
            {agenda.decisionPoints.length}개 중 {decided}개 결정{undecided > 0 ? ` · ${undecided}개 미결` : ''}
          </span>
          {canEdit && onAddDecision && agenda.decisionPoints.length < DECISION_MAX_COUNT && (
            <button
              type="button"
              className={styles.iconButton}
              aria-label="결정할 사항 추가"
              onClick={() => setAddingAgendaId(agenda.id)}
            >
              <Icon src={addIcon} size={ICON_SIZE} />
            </button>
          )}
        </div>
        <ul className={styles.decisions}>
          {agenda.decisionPoints.map((decision) => (
            <DecisionCard
              key={decision.id}
              decision={decision}
              state={decision.id === discussingId ? 'discussing' : decision.status}
              discussingMinutes={timing?.minutes}
              isPaused={isPaused}
              isSelected={decision.id === selectedDecisionId}
              canEdit={canEdit}
              // 근거 창이 떠 있을 때 같은 카드를 다시 눌러도 닫지 않는다. 닫기는 창의 X로만 (SCRUM-365)
              onSelect={() => onSelectDecision(decision.id)}
              onSave={(summary, confirmed) => onSaveDecision(decision.id, summary, confirmed)}
              onChangeStatus={(status) => onChangeDecisionStatus(decision.id, status)}
            />
          ))}
          {canEdit && onAddDecision && addingAgendaId === agenda.id && (
            <NewDecisionCard onAdd={onAddDecision} onClose={() => setAddingAgendaId(undefined)} />
          )}
        </ul>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="live-summary-title" className={`${styles.sectionTitle} ${styles.summaryTitle}`}>
            이 안건 요약
          </h2>
          {isAiAvailable ? (
            // 지금 논의 중인 안건, 또는 정리된 요약이 있는 안건이면 보인다 (SCRUM-365)
            (isCurrent || hasSummary) && <span className={styles.sectionMeta}>· AI가 정리 중</span>
          ) : (
            <span className={styles.aiPausedChip}>
              <Icon src={refreshIcon} size={ICON_SIZE - 4} />
              AI 일시 중단 · 이전 내용까지 정리됨
            </span>
          )}
        </div>
        {notice}
        {hasSummary ? (
          <>
            {agenda.summary.length > 0 && <p className={styles.summary}>{agenda.summary.join(' ')}</p>}
            {(agenda.opinions.length > 0 || agenda.openIssues.length > 0) && (
              <div className={styles.opinionColumns}>
                <div className={styles.opinionBox}>
                  <p className={`${styles.opinionLabel} ${styles.opinionMain}`}>주요 의견</p>
                  <ul className={styles.opinionList}>
                    {agenda.opinions.map((opinion) => (
                      <li key={opinion}>{opinion}</li>
                    ))}
                  </ul>
                </div>
                <div className={styles.opinionBox}>
                  <p className={`${styles.opinionLabel} ${styles.opinionOpen}`}>아직 합의되지 않은 부분</p>
                  <ul className={styles.opinionList}>
                    {agenda.openIssues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </>
        ) : (
          // MSG-024. 디자인 07 Live_01 EmptyState: 자는 캐릭터, 제목, 설명 (SCRUM-365).
          // QA 157 회의 중에 막 등록한 안건은 "안건을 등록했어요"
          agenda.addedDuringMeeting ? (
            <EmptyState
              className={styles.summaryEmpty}
              character={doneCharacter}
              characterSize={EMPTY_CHARACTER_SIZE}
              title="안건을 등록했어요"
              description="회의가 이어지면 논의 내용을 이곳에 정리해 드려요."
            />
          ) : (
            <EmptyState
              className={styles.summaryEmpty}
              character={emptyCharacter}
              title="아직 논의 내용이 없어요"
              description="회의 발언이 시작되면 이곳에서 논의 흐름과 주요 의견을 확인할 수 있어요"
            />
          )
        )}
        {/* 디자인 07 Live_01: 요약도 할 일도 없으면 할 일 칸을 숨긴다 */}
        {(hasSummary || agenda.todos.length > 0) && (
        <div className={styles.todoCard}>
          <p className={styles.todoHead}>
            <Icon src={todoIcon} size={ICON_SIZE} />
            할 일 <span className={styles.todoCount}>{agenda.todos.length}</span>
          </p>
          {agenda.todos.length > 0 ? (
            <TodoList
              variant="table"
              todos={agenda.todos}
              onSave={canEdit ? onSaveTodo : undefined}
              doneIds={doneTodoIds}
              onToggleDone={canEdit ? onToggleTodo : undefined}
              people={todoPeople}
            />
          ) : (
            <p className={styles.todoEmpty}>회의에서 할 일이 나오면 담당자·기한과 함께 여기에 모여요</p>
          )}
        </div>
        )}
      </section>
    </div>
  );
}
