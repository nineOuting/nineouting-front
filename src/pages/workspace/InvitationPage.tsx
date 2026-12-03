import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { logout } from '../../api/auth';
import { errorMessage, isApiError } from '../../api/client';
import { getMe } from '../../api/user';
import { getInvitation, type InvitationInfo } from '../../api/workspace';
import AuthLayout from '../../components/AuthLayout';
import Button from '../../components/Button';
import { INVITE_EXPIRED, INVITE_OPEN_FAILED_TITLE } from './inviteMessages';
import InviteExpiredScreen from './InviteExpiredScreen';
import type { HomeLocationState } from './pendingInvite';
import styles from './InvitationPage.module.css';

type State =
  | { type: 'loading' }
  | { type: 'error'; message: string; isExpired: boolean }
  | { type: 'ready'; invitation: InvitationInfo; myEmail: string };

// 만료와 잘못된 초대를 서버가 같은 코드로 돌려준다
const INVITATION_INVALID = 'INVITATION_INVALID';

/**
 * REQ-127 이메일 초대 수락 (초대 메일의 링크 /invitations/{token}).
 * 수락할 수 있으면 홈으로 넘겨 홈 화면 위에 참여 확인 창을 띄운다 (디자인 InviteAcceptPage_Fix, HomeInviteDialog).
 * 만료되면 디자인 InviteExpiredPage (개선사항 QA 120). 이미 멤버·다른 계정 화면은 디자인이 없어 로그인 화면 틀에 간단히 둔다
 */
export default function InvitationPage() {
  const navigate = useNavigate();
  const { token = '' } = useParams();
  const [state, setState] = useState<State>({ type: 'loading' });

  useEffect(() => {
    let isCurrent = true;
    Promise.all([getInvitation(token), getMe()])
      .then(([invitation, me]) => {
        if (!isCurrent) {
          return;
        }
        if (!invitation.member && invitation.emailMatches) {
          const homeState: HomeLocationState = {
            invite: {
              kind: 'mail',
              token,
              workspaceId: invitation.workspaceId,
              workspaceName: invitation.workspaceName,
              inviterName: invitation.inviterName,
              summary: invitation.summary,
            },
          };
          navigate('/home', { replace: true, state: homeState });
          return;
        }
        setState({ type: 'ready', invitation, myEmail: me.email });
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setState({ type: 'error', message: errorMessage(error), isExpired: isApiError(error, INVITATION_INVALID) });
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [token, navigate]);

  /** 초대받은 이메일 계정으로 다시 로그인하면 이 화면으로 돌아온다 */
  const switchAccount = async () => {
    await logout().catch(() => undefined);
    navigate('/login', { replace: true, state: { from: `/invitations/${token}` } });
  };

  if (state.type === 'error') {
    return (
      <AuthLayout>
        <InviteExpiredScreen
          title={state.isExpired ? INVITE_EXPIRED.title : INVITE_OPEN_FAILED_TITLE}
          message={state.isExpired ? INVITE_EXPIRED.message : state.message}
          actionLabel="홈으로"
          onAction={() => navigate('/home', { replace: true })}
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout className={styles.page}>
      <section className={styles.card} aria-labelledby="invitation-title">
        {state.type === 'loading' && <p className={styles.caption}>초대 정보를 불러오는 중이에요.</p>}
        {state.type === 'ready' && (
          <>
            <h1 id="invitation-title" className={styles.title}>
              {state.invitation.workspaceName} 워크스페이스에 초대받았어요
            </h1>
            <p className={styles.caption}>초대받은 이메일: {state.invitation.email}</p>
            {state.invitation.member ? (
              <>
                <p className={styles.caption}>이미 참여 중인 워크스페이스예요.</p>
                <Button onClick={() => navigate(`/workspaces/${state.invitation.workspaceId}`, { replace: true })}>
                  워크스페이스로 이동
                </Button>
              </>
            ) : (
              <>
                <p className={styles.error}>
                  지금 로그인한 계정({state.myEmail})은 초대받은 이메일이 아니에요. 초대받은 이메일 계정으로 로그인해
                  주세요.
                </p>
                <Button onClick={switchAccount}>다른 계정으로 로그인</Button>
              </>
            )}
          </>
        )}
      </section>
    </AuthLayout>
  );
}
