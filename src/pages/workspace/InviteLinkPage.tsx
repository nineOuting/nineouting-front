import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { errorMessage, isApiError } from '../../api/client';
import { getInviteLink, type InviteLinkInfo } from '../../api/workspace';
import AuthLayout from '../../components/AuthLayout';
import Button from '../../components/Button';
import Spinner from '../../components/Spinner';
import { INVITE_EXPIRED, INVITE_OPEN_FAILED_TITLE } from './inviteMessages';
import InviteExpiredScreen from './InviteExpiredScreen';
import type { HomeLocationState } from './pendingInvite';
import styles from './InvitationPage.module.css';

const SPINNER_SIZE = 16;

type State =
  | { type: 'loading' }
  | { type: 'error'; message: string; isExpired: boolean }
  | { type: 'member'; invite: InviteLinkInfo };

// 만료와 잘못된 링크를 서버가 같은 코드로 돌려준다
const INVITE_LINK_INVALID = 'INVITE_LINK_INVALID';

/**
 * REQ-015 초대 링크 입장 (/invites/{token}). 2026-10-28부터 승인 없이 바로 참여한다.
 * 참여할 수 있으면 홈으로 넘겨 홈 화면 위에 참여 확인 창을 띄운다 (디자인 InviteAcceptPage_Fix, HomeInviteDialog).
 * 만료된 링크는 MSG-060 (디자인 InviteExpiredPage). 로그인한 뒤에 열려 [로그인 화면으로] 대신 [홈으로]를 둔다
 */
export default function InviteLinkPage() {
  const navigate = useNavigate();
  const { token = '' } = useParams();
  const [state, setState] = useState<State>({ type: 'loading' });

  useEffect(() => {
    let isCurrent = true;
    getInviteLink(token)
      .then((invite) => {
        if (!isCurrent) {
          return;
        }
        if (invite.isMember) {
          setState({ type: 'member', invite });
          return;
        }
        const homeState: HomeLocationState = {
          invite: {
            kind: 'link',
            token,
            workspaceId: invite.workspaceId,
            workspaceName: invite.workspaceName,
            inviterName: invite.inviterName,
            summary: invite.summary,
          },
        };
        navigate('/home', { replace: true, state: homeState });
      })
      .catch(
        (error: unknown) =>
          isCurrent &&
          setState({ type: 'error', message: errorMessage(error), isExpired: isApiError(error, INVITE_LINK_INVALID) }),
      );
    return () => {
      isCurrent = false;
    };
  }, [token, navigate]);

  const goHome = () => navigate('/home', { replace: true });

  if (state.type === 'error') {
    return (
      <AuthLayout>
        <InviteExpiredScreen
          title={state.isExpired ? INVITE_EXPIRED.title : INVITE_OPEN_FAILED_TITLE}
          message={state.isExpired ? INVITE_EXPIRED.message : state.message}
          actionLabel="홈으로"
          onAction={goHome}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout className={styles.page}>
      <section className={styles.card} aria-labelledby="invite-link-title">
        {state.type === 'loading' && (
          <p className={styles.caption}>
            <Spinner size={SPINNER_SIZE} />
            초대 정보를 불러오는 중이에요
          </p>
        )}
        {state.type === 'member' && (
          <>
            <h1 id="invite-link-title" className={styles.title}>
              {state.invite.workspaceName} 워크스페이스에 초대받았어요
            </h1>
            <p className={styles.caption}>이미 참여 중인 워크스페이스예요.</p>
            <Button onClick={() => navigate(`/workspaces/${state.invite.workspaceId}`, { replace: true })}>
              워크스페이스로 이동
            </Button>
          </>
        )}
      </section>
    </AuthLayout>
  );
}
