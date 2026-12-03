import unknownCharacter from '../../assets/characters/unknown.svg';
import Button from '../../components/Button';
import Icon from '../../components/Icon';
import styles from './InviteExpiredScreen.module.css';

// 디자인 Character 기본 크기
const CHARACTER_SIZE = 160;

interface InviteExpiredScreenProps {
  title: string;
  message: string;
  actionLabel: string;
  onAction: () => void;
}

/**
 * 디자인 InviteExpiredPage (MSG-060, 개선사항 QA 120): 카드 없이 캐릭터, 큰 제목, 설명, lg 버튼.
 * 공통 EmptyState는 제목이 작아 회원가입 완료 화면처럼 따로 그린다. AuthLayout 안에 둔다
 */
export default function InviteExpiredScreen({ title, message, actionLabel, onAction }: InviteExpiredScreenProps) {
  return (
    <section className={styles.screen} aria-labelledby="invite-expired-title">
      {/* 모양만 쓰고 색은 테마의 보라(--primary-default)로 칠한다 */}
      <Icon src={unknownCharacter} size={CHARACTER_SIZE} className={styles.character} />
      <div className={styles.texts}>
        <h1 id="invite-expired-title" className={styles.title}>
          {title}
        </h1>
        <p className={styles.message}>{message}</p>
      </div>
      <Button block={false} onClick={onAction}>
        {actionLabel}
      </Button>
    </section>
  );
}
