import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { errorMessage } from '../../api/client';
import { acceptInvitation, joinByInviteLink } from '../../api/workspace';
import JoinConfirmDialog from './JoinConfirmDialog';
import type { HomeLocationState } from './pendingInvite';

/**
 * 디자인 InviteAcceptPage_Fix: 초대 화면이 넘긴 초대가 있으면 홈 화면 위에 참여 확인 창을 띄운다.
 * location.state는 브라우저 기록에 남아 새로고침해도 창이 다시 뜬다. [거절하기]가 기록의 초대를 지운다
 */
export default function HomeInviteDialog() {
  const navigate = useNavigate();
  const invite = (useLocation().state as HomeLocationState | null)?.invite;
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string>();

  if (!invite) {
    return null;
  }

  const close = () => navigate('/home', { replace: true, state: null });

  const join = async () => {
    setIsJoining(true);
    try {
      await (invite.kind === 'link' ? joinByInviteLink(invite.token) : acceptInvitation(invite.token));
      navigate(`/workspaces/${invite.workspaceId}`, { replace: true });
    } catch (error) {
      setJoinError(errorMessage(error));
      setIsJoining(false);
    }
  };

  return (
    <JoinConfirmDialog
      workspaceName={invite.workspaceName}
      inviterName={invite.inviterName}
      // 요약이 생기기 전 기록(history.state)에 남은 초대는 요약 없이 띄운다
      summary={invite.summary ?? { memberPreviews: [] }}
      error={joinError}
      isBusy={isJoining}
      onReject={close}
      onJoin={join}
    />
  );
}
