import { useState, type FormEvent } from 'react';
import Button from '../../../components/Button';
import Dialog from '../../../components/Dialog';
import TextField from '../../../components/TextField';
import useCloseGuard from '../../../components/useCloseGuard';

// meeting-service AddAgendaRequest 길이 제한과 같다
const TITLE_MAX_LENGTH = 100;
// MSG-029
const EMPTY_TITLE_MESSAGE = '안건 제목을 입력해 주세요.';

interface AddAgendaModalProps {
  /** 새 안건 제안(REQ-091)에서 열면 제안된 제목을 채워 둔다 */
  initialTitle?: string;
  onCancel: () => void;
  onAdd: (title: string, decisionPoints: string[]) => void;
}

/** REQ-090 회의 중 안건 추가. 안건 제목만 받는다 (SCRUM-365, 디자인 요청) */
export default function AddAgendaModal({ initialTitle = '', onCancel, onAdd }: AddAgendaModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const [titleError, setTitleError] = useState<string>();
  // REQ-179 입력한 내용이 있으면 닫기 전에 묻는다
  const { requestClose, confirmElement } = useCloseGuard(title.trim() !== initialTitle.trim(), onCancel);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTitleError(title.trim() ? undefined : EMPTY_TITLE_MESSAGE);
    if (!title.trim()) {
      return;
    }
    // QA 161 결정할 사항 0개 안건을 받으므로 빈 목록으로 보낸다 (예전에는 '결정할 사항' 문구를 채워 보냈다)
    onAdd(title.trim(), []);
  };

  return (
    <>
      <Dialog
        title="안건 추가"
        description="추가한 안건은 안건 목록 맨 아래에 들어가요."
        width="sm"
        onClose={requestClose}
        onSubmit={handleSubmit}
        footer={
          <>
            <Button variant="secondary" size="md" onClick={requestClose}>
              취소
            </Button>
            <Button type="submit" size="md">
              추가하기
            </Button>
          </>
        }
      >
        <TextField
          label="안건 제목"
          required
          placeholder="예: 온보딩 튜토리얼 영상 제작"
          maxLength={TITLE_MAX_LENGTH}
          value={title}
          error={titleError}
          autoFocus
          onChange={(event) => {
            setTitle(event.target.value);
            setTitleError(undefined);
          }}
        />
      </Dialog>
      {confirmElement}
    </>
  );
}
