import type { InviteWorkspaceSummary } from '../../api/workspace';

/**
 * 초대 화면에서 홈으로 넘기는 초대 정보 (디자인 InviteAcceptPage_Fix: 홈 화면 위에 참여 확인 창).
 * 초대 화면이 정보를 확인한 뒤 /home의 location.state에 담아 보내고, 홈이 창을 띄운다
 */
export interface PendingInvite {
  /** link: 초대 링크 (/invites), mail: 메일 초대 (/invitations) */
  kind: 'link' | 'mail';
  token: string;
  workspaceId: number;
  workspaceName: string;
  inviterName: string | null;
  summary: InviteWorkspaceSummary;
}

export interface HomeLocationState {
  invite?: PendingInvite;
}
