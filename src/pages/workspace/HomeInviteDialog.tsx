import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { errorMessage } from '../../api/client';
import { acceptInvitation, joinByInviteLink } from '../../api/workspace';
import JoinConfirmDialog from './JoinConfirmDialog';
import type { HomeLocationState } from './pendingInvite';

/**
 * 디자인 InviteAcceptPage_Fix: 초대 화면이 넘긴 초대가 있으면 홈 화면 위에 참여 확인 창을 띄운다.
 * 새로고침하면 location.state가 없어져 창이 닫힌다 (초대 링크를 다시 열면 된다)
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
      error={joinError}
      isBusy={isJoining}
      onReject={close}
      onJoin={join}
    />
  );
}
