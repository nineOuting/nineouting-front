import type { InviteWorkspaceSummary } from '../../api/workspace';
import AvatarStack from '../../components/AvatarStack';
import Button from '../../components/Button';
import Dialog from '../../components/Dialog';
import styles from './InvitationPage.module.css';

// 디자인 InviteAcceptPage_Fix: 사진 4개 + "+N"
const AVATAR_MAX = 4;

interface JoinConfirmDialogProps {
  workspaceName: string;
  inviterName: string | null;
  summary: InviteWorkspaceSummary;
  error?: string;
  isBusy: boolean;
  onReject: () => void;
  onJoin: () => void;
}

/** 둘째 줄 "멤버 8명 · 프로젝트 폴더 4개". 서버가 준 값만 잇고, 둘 다 없으면 줄을 뺀다 (SCRUM-480 배포 전) */
function summaryLine({ memberCount, folderCount }: InviteWorkspaceSummary) {
  return [
    memberCount !== undefined && `멤버 ${memberCount}명`,
    folderCount !== undefined && `프로젝트 폴더 ${folderCount}개`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * REQ-015 초대 참여 확인 창 (MSG-059): [거절하기]는 아무것도 남기지 않고 홈으로 간다.
 * 문구와 구성은 디자인 InviteAcceptPage_Fix (개선사항 QA 121)
 */
export default function JoinConfirmDialog({
  workspaceName,
  inviterName,
  summary,
  error,
  isBusy,
  onReject,
  onJoin,
}: JoinConfirmDialogProps) {
  const invitedLine = inviterName
    ? `${inviterName} 님이 ${workspaceName} 워크스페이스에 초대했어요.`
    : `${workspaceName} 워크스페이스에 초대받았어요.`;
  const countLine = summaryLine(summary);
  const hasAvatars = summary.memberPreviews.length > 0;

  return (
    <Dialog
      title="워크스페이스에 참여할까요?"
      description={countLine ? `${invitedLine}\n${countLine}` : invitedLine}
      hideClose
      closeOnDimClick={false}
      onClose={onReject}
      footer={
        <>
          <Button variant="secondary" size="md" disabled={isBusy} onClick={onReject}>
            거절하기
          </Button>
          <Button isLoading={isBusy} variant="primary" size="md" disabled={isBusy} onClick={onJoin}>
            {isBusy ? '참여하는 중' : '참여하기'}
          </Button>
        </>
      }
    >
      {(hasAvatars || error) && (
        <>
          {hasAvatars && (
            <AvatarStack
              members={summary.memberPreviews}
              max={AVATAR_MAX}
              total={summary.memberCount}
              label={`멤버 ${summary.memberCount ?? summary.memberPreviews.length}명`}
            />
          )}
          {error && <p className={styles.error}>{error}</p>}
        </>
      )}
    </Dialog>
  );
}
