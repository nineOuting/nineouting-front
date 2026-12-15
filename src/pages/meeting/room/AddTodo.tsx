import { useState, type KeyboardEvent } from 'react';
import styles from './AddTodo.module.css';

// meeting-service AgendaItemEditRequest task 길이 제한과 같다
const TASK_MAX_LENGTH = 500;

interface AddTodoProps {
  onAdd: (task: string) => void;
}

/**
 * 디자인 QA 163 AddTodo (4742:42423): 할 일 목록 아래 [+ 할 일 추가]. 누른 뒤의 입력 모양은 디자인이 없어
 * 할 일 줄(점 · 할 일)과 같은 모양의 한 줄 입력 칸으로 둔다. Enter로 더하고 Esc로 닫는다
 */
export default function AddTodo({ onAdd }: AddTodoProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [task, setTask] = useState('');

  const close = () => {
    setIsOpen(false);
    setTask('');
  };
  const submit = () => {
    const trimmed = task.trim();
    if (trimmed) {
      onAdd(trimmed);
    }
    close();
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // 한글 조합 중 Enter는 글자 확정이라 넘긴다
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      submit();
    } else if (event.key === 'Escape') {
      close();
    }
  };

  if (!isOpen) {
    return (
      <button type="button" className={styles.add} onClick={() => setIsOpen(true)}>
        <span className={styles.lead} aria-hidden="true">
          +
        </span>
        할 일 추가
      </button>
    );
  }
  return (
    <div className={styles.row}>
      <span className={styles.bullet} aria-hidden="true">
        •
      </span>
      <input
        className={styles.input}
        value={task}
        maxLength={TASK_MAX_LENGTH}
        placeholder="할 일을 입력하고 Enter"
        aria-label="추가할 할 일"
        autoFocus
        onChange={(event) => setTask(event.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={submit}
      />
    </div>
  );
}
