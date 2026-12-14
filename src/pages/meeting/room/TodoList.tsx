import { useRef, useState, type KeyboardEvent } from 'react';
import editIcon from '../../../assets/icons/create-sm.svg';
import personIcon from '../../../assets/icons/person-sm.svg';
import dueDateIcon from '../../../assets/icons/due-date.svg';
import Icon from '../../../components/Icon';
import type { RoomTodo } from '../../../types/meetingRoom';
import AssigneePicker, { type PickerPerson } from './AssigneePicker';
import DueDatePicker from './DueDatePicker';
import room from './room.module.css';
import styles from './TodoList.module.css';
import Avatar from '../../../components/Avatar';

const NO_ASSIGNEE = '담당자 미정';
const EDIT_ICON_SIZE = 16;
const CHIP_ICON_SIZE = 14;

/** 담당자를 참석자 명단과 맞춘 결과를 이름 옆에 붙인다 (명단과 맞으면 이름만) */
const ASSIGNEE_NOTES: Partial<Record<string, string>> = {
  NOT_IN_ROSTER: '참석자 아님',
  AMBIGUOUS: '동명이인 확인',
};

export interface TodoChange {
  task: string;
  assignee: string;
  due: string;
  /** 담당자 선택 창에서 정한 사람 번호 (외부 담당자는 null). 없으면 이름으로 맞춘다 */
  assigneeUserId?: number | null;
}

/** 담당자 선택 창에 보일 사람 (회의 참석자 → 워크스페이스 멤버) */
export interface AssigneePeople {
  attendees: PickerPerson[];
  members: PickerPerson[];
}

interface TodoListProps {
  todos: RoomTodo[];
  /** 넘기면 회의록 작성자가 할 일, 담당자, 기한을 고친다 */
  onSave?: (todo: RoomTodo, change: TodoChange) => void;
  /** bullet: 디자인 QA 163 회의 중 할 일 점 목록 (할 일 · 담당자 칩 · 기한 칩, 완료 체크 없음) */
  variant?: 'list' | 'bullet';
  /** bullet에서 담당자 칩의 얼굴과 선택 창 목록 */
  people?: AssigneePeople;
}

function assigneeLabel(todo: RoomTodo) {
  if (!todo.assignee || todo.assigneeStatus === 'UNASSIGNED') {
    return { text: NO_ASSIGNEE, className: styles.unassigned };
  }
  const note = todo.assigneeStatus ? ASSIGNEE_NOTES[todo.assigneeStatus] : undefined;
  if (note) {
    return { text: `${todo.assignee} (${note})`, className: styles.assigneeWarning };
  }
  return { text: todo.assignee, className: styles.assignee };
}

/** REQ-097 할 일·담당자·기한 (임시 디자인). 담당자가 참석자가 아니거나 동명이인이면 주황 표시 */
export default function TodoList({
  todos,
  onSave,
  variant = 'list',
  people = { attendees: [], members: [] },
}: TodoListProps) {
  const [editing, setEditing] = useState<{ id: string; change: TodoChange } | null>(null);
  // 담당자 선택 창이 열린 할 일
  const [pickingId, setPickingId] = useState<string | null>(null);
  const pickerAnchorRef = useRef<HTMLSpanElement>(null);
  // 기한 달력이 열린 할 일
  const [datingId, setDatingId] = useState<string | null>(null);
  const dueAnchorRef = useRef<HTMLSpanElement>(null);
  const everyone = [...people.attendees, ...people.members];

  /** 담당자만 바꿔 저장한다 (할 일·기한은 그대로) */
  const saveAssignee = (todo: RoomTodo, assignee: string, assigneeUserId: number | null) => {
    setPickingId(null);
    onSave?.(todo, { task: todo.task, assignee, due: todo.due ?? '', assigneeUserId });
  };
  const startEditing = (todo: RoomTodo) =>
    setEditing({ id: todo.id, change: { task: todo.task, assignee: todo.assignee ?? '', due: todo.due ?? '' } });

  const finish = (todo: RoomTodo) => {
    if (editing && editing.change.task.trim()) {
      onSave?.(todo, {
        task: editing.change.task.trim(),
        assignee: editing.change.assignee.trim(),
        due: editing.change.due.trim(),
      });
    }
    setEditing(null);
  };

  const keyDown = (event: KeyboardEvent<HTMLInputElement>, todo: RoomTodo) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      finish(todo);
    } else if (event.key === 'Escape') {
      setEditing(null);
    }
  };

  /**
   * 디자인 QA 164 TodoChip 담당자 (회의 중 화면 개선 12/13): 지정 전(점선) → AI 추정(유리 광택 테두리) → 누르면 확정 →
   * 확정 칩을 누르면 목록이 열려 고친다 → 고른 값으로 다시 확정. 외부 담당자는 ? 얼굴
   */
  const renderAssigneeChip = (todo: RoomTodo, hasAssignee: boolean) => {
    const isExternal = hasAssignee && todo.assigneeStatus === 'NOT_IN_ROSTER';
    const isEstimated = hasAssignee && !todo.edited;
    const isOpen = pickingId === todo.id;
    const person = everyone.find(({ userId }) => userId === todo.assigneeUserId);
    const avatar = !hasAssignee ? (
      <Icon src={personIcon} size={CHIP_ICON_SIZE} />
    ) : isExternal ? (
      <span className={`${styles.chipAvatar} ${styles.chipAvatarExternal}`} aria-hidden="true">
        ?
      </span>
    ) : person ? (
      <Avatar url={person.profileImageUrl} className={styles.chipAvatar} />
    ) : (
      // 계정과 이어지지 않은 이름 (AI가 누구인지 정하지 못함 등)은 계정 사진이 아니라 이름 첫 글자
      <span className={styles.chipAvatar} aria-hidden="true">
        {todo.assignee?.slice(0, 1)}
      </span>
    );
    const chipClass = [
      styles.chip,
      hasAssignee ? styles.chipPerson : styles.chipEmpty,
      isEstimated && !isOpen ? styles.chipEstimated : '',
      isOpen ? styles.chipOpen : '',
    ]
      .filter(Boolean)
      .join(' ');
    const name = hasAssignee ? todo.assignee : '담당자 지정';

    return (
      <span ref={isOpen ? pickerAnchorRef : undefined} className={styles.chipAnchor}>
        <button
          type="button"
          className={chipClass}
          disabled={!onSave}
          aria-haspopup={isEstimated ? undefined : 'listbox'}
          aria-expanded={isEstimated ? undefined : isOpen}
          aria-label={isEstimated ? `${todo.task} 담당자 ${name} 확정` : `${todo.task} 담당자 ${hasAssignee ? name : '선택'}`}
          onClick={() => {
            setDatingId(null);
            if (isEstimated) {
              // AI 추정 칩은 누르면 그대로 확정한다
              saveAssignee(todo, todo.assignee ?? '', todo.assigneeUserId ?? null);
              return;
            }
            setPickingId((id) => (id === todo.id ? null : todo.id));
          }}
        >
          {avatar}
          {name}
        </button>
        {isOpen && (
          <AssigneePicker
            attendees={people.attendees}
            members={people.members}
            selectedUserId={todo.assigneeUserId}
            anchorRef={pickerAnchorRef}
            onSelect={(picked) => saveAssignee(todo, picked.name, picked.userId)}
            onExternal={(external) => saveAssignee(todo, external, null)}
            onClose={() => setPickingId(null)}
          />
        )}
      </span>
    );
  };

  /** 디자인 QA 164 TodoChip 기한: 지정 전(점선) → AI 추정 → 누르면 확정 → 확정 칩을 누르면 달력 */
  const renderDueChip = (todo: RoomTodo) => {
    const isOpen = datingId === todo.id;
    const isEstimated = Boolean(todo.due) && !todo.edited;
    return (
      <span ref={isOpen ? dueAnchorRef : undefined} className={styles.chipAnchor}>
        <button
          type="button"
          className={[
            styles.chip,
            todo.due ? '' : styles.chipEmpty,
            isEstimated && !isOpen ? styles.chipEstimated : '',
            isOpen ? styles.chipOpen : '',
          ]
            .filter(Boolean)
            .join(' ')}
          disabled={!onSave}
          aria-haspopup={isEstimated ? undefined : 'dialog'}
          aria-expanded={isEstimated ? undefined : isOpen}
          aria-label={isEstimated ? `${todo.task} 기한 ${todo.due} 확정` : `${todo.task} 기한 ${todo.due ?? '선택'}`}
          onClick={() => {
            setPickingId(null);
            if (isEstimated) {
              onSave?.(todo, { task: todo.task, assignee: todo.assignee ?? '', due: todo.due ?? '' });
              return;
            }
            setDatingId((id) => (id === todo.id ? null : todo.id));
          }}
        >
          <Icon src={dueDateIcon} size={CHIP_ICON_SIZE} />
          {todo.due ?? '기한 지정'}
        </button>
        {isOpen && (
          <DueDatePicker
            value={todo.due}
            anchorRef={dueAnchorRef}
            onSelect={(dueText) => {
              setDatingId(null);
              // 할 일·담당자는 그대로 (같은 담당자면 번호와 명단 맞춤 결과도 그대로 남는다)
              onSave?.(todo, { task: todo.task, assignee: todo.assignee ?? '', due: dueText });
            }}
            onClose={() => setDatingId(null)}
          />
        )}
      </span>
    );
  };

  return (
    <ul className={variant === 'bullet' ? styles.bulletList : styles.list}>
      {todos.map((todo) => {
        if (editing?.id === todo.id) {
          const change = editing.change;
          const update = (patch: Partial<TodoChange>) => setEditing({ id: todo.id, change: { ...change, ...patch } });
          return (
            <li key={todo.id} className={styles.editRow}>
              <input
                className={styles.input}
                aria-label="할 일"
                value={change.task}
                autoFocus
                onChange={(event) => update({ task: event.target.value })}
                onKeyDown={(event) => keyDown(event, todo)}
              />
              <input
                className={`${styles.input} ${styles.short}`}
                aria-label="담당자"
                placeholder={NO_ASSIGNEE}
                value={change.assignee}
                onChange={(event) => update({ assignee: event.target.value })}
                onKeyDown={(event) => keyDown(event, todo)}
              />
              <input
                className={`${styles.input} ${styles.short}`}
                aria-label="기한"
                placeholder="기한 미정"
                value={change.due}
                onChange={(event) => update({ due: event.target.value })}
                onKeyDown={(event) => keyDown(event, todo)}
              />
              <button type="button" className={styles.save} onClick={() => finish(todo)}>
                저장
              </button>
              <button type="button" className={styles.cancel} onClick={() => setEditing(null)}>
                취소
              </button>
            </li>
          );
        }
        const label = assigneeLabel(todo);
        if (variant === 'bullet') {
          const hasAssignee = Boolean(todo.assignee) && todo.assigneeStatus !== 'UNASSIGNED';
          return (
            <li key={todo.id} className={styles.bulletRow}>
              <span className={styles.bullet} aria-hidden="true">
                •
              </span>
              <span className={styles.bulletTask}>{todo.task}</span>
              <span className={styles.metas}>
                {renderAssigneeChip(todo, hasAssignee)}
                {renderDueChip(todo)}
              </span>
            </li>
          );
        }
        return (
          <li key={todo.id} className={styles.item}>
            <span className={styles.task}>{todo.task}</span>
            <span className={label.className}>{label.text}</span>
            {todo.due && <span className={styles.due}>{todo.due}</span>}
            {onSave && (
              <button
                type="button"
                className={room.iconButton}
                aria-label={`${todo.task} 고치기`}
                onClick={() => startEditing(todo)}
              >
                <Icon src={editIcon} size={EDIT_ICON_SIZE} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
