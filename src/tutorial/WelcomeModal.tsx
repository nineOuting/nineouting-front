import Button from '../components/Button';
import Modal from '../components/Modal';
import welcomeVisual from '../assets/tutorial/welcome-visual.png';
import styles from './WelcomeModal.module.css';

interface WelcomeModalProps {
  onStart: () => void;
  onLater: () => void;
}

/** QA 147 가입 후 홈에서 처음 뜨는 환영 모달 (피그마 WelcomeModal 4764:13376) */
export default function WelcomeModal({ onStart, onLater }: WelcomeModalProps) {
  return (
    <Modal labelledBy="welcome-title" onClose={onLater} className={styles.card}>
      <img src={welcomeVisual} alt="" className={styles.visual} />
      <div className={styles.body}>
        <h2 id="welcome-title" className={styles.title}>
          회의의 처음부터 끝까지, 넵넵이 함께해요
        </h2>
        <p className={styles.description}>
          넵넵의 기능을 하나씩 써 볼까요?
          <br />
          튜토리얼은 도움말에서 언제든 다시 할 수 있어요.
        </p>
      </div>
      <div className={styles.footer}>
        <Button variant="secondary" size="md" block={false} onClick={onLater}>
          나중에 할게요
        </Button>
        <Button size="md" block={false} onClick={onStart}>
          튜토리얼 시작하기
        </Button>
      </div>
    </Modal>
  );
}
