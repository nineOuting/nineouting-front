import { useEffect } from 'react';
import Button from '../components/Button';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import closeIcon from '../assets/icons/close-sm.svg';
import doneCheckIcon from '../assets/tutorial/done-check.svg';
import doneVisual from '../assets/tutorial/done.png';
import symbolIcon from '../assets/tutorial/symbol.svg';
import { track } from '../utils/track';
import { TUTORIAL_STEPS } from './tutorialSteps';
import { TUTORIAL_STEP_COUNT, type TutorialStepNo } from './tutorialStore';
import styles from './TutorialModal.module.css';

const CLOSE_ICON_SIZE = 16;
const CHECK_ICON_SIZE = 16;

interface TutorialModalProps {
  step: TutorialStepNo | 'done';
  completed: TutorialStepNo[];
  onSelect: (step: TutorialStepNo) => void;
  onGo: (step: TutorialStepNo) => void;
  onClose: () => void;
  onFinish: () => void;
}

/** 피그마 TutorialProgress: 끝낸 단계 수 / 5 */
function TutorialProgress({ count }: { count: number }) {
  return (
    <div className={styles.progress}>
      <p className={styles.progressText}>넵넵의 기본 기능을 하나씩 완료해 보세요.</p>
      <div className={styles.progressRow}>
        <span className={styles.progressTrack}>
          <span className={styles.progressFill} style={{ width: `${(count / TUTORIAL_STEP_COUNT) * 100}%` }} />
        </span>
        <span className={styles.progressCount}>
          {count} / {TUTORIAL_STEP_COUNT}
        </span>
      </div>
    </div>
  );
}

/**
 * QA 147 넵넵 튜토리얼 모달 (피그마 TutorialModal 4793:14008).
 * 왼쪽 단계 목록(예정, 지금, 완료)과 진행 막대, 오른쪽 단계 설명과 [○○ 가기]. 목록을 누르면 그 단계를 보여 준다
 */
export default function TutorialModal({ step, completed, onSelect, onGo, onClose, onFinish }: TutorialModalProps) {
  const info = step === 'done' ? null : TUTORIAL_STEPS.find((item) => item.step === step);
  const groups = [...new Set(TUTORIAL_STEPS.map((item) => item.group))];

  // 튜토리얼 GTM 이벤트: 완료 화면이 뜨면 tutorial_complete
  useEffect(() => {
    if (step === 'done') {
      track('tutorial_complete');
    }
  }, [step]);

  // [다음에 하기]나 X로 닫으면 tutorial_skip (보고 있던 단계). 완료 화면에서 닫는 것은 건너뛰기가 아니다
  const close = () => {
    if (step !== 'done') {
      track('tutorial_skip', { step });
    }
    onClose();
  };

  return (
    <Modal labelledBy="tutorial-title" onClose={close} className={styles.card}>
      <div className={styles.header}>
        <div className={styles.brand}>
          <img src={symbolIcon} alt="" className={styles.symbol} />
          <span className={styles.brandName}>넵넵 튜토리얼</span>
        </div>
        <button type="button" className={styles.close} aria-label="튜토리얼 닫기" onClick={close}>
          <Icon src={closeIcon} size={CLOSE_ICON_SIZE} />
        </button>
      </div>
      <div className={styles.content}>
        <nav className={styles.checklist} aria-label="튜토리얼 단계">
          <TutorialProgress count={completed.length} />
          {groups.map((group) => (
            <div key={group} className={styles.group}>
              <p className={styles.groupLabel}>{group}</p>
              {TUTORIAL_STEPS.filter((item) => item.group === group).map((item) => {
                const isDone = completed.includes(item.step);
                const isNow = item.step === step;
                const state = isNow ? 'now' : isDone ? 'done' : 'todo';
                return (
                  // 피그마 TutorialChecklistItem: todo 예정, now 지금 단계, done 끝낸 단계
                  <button
                    key={item.step}
                    type="button"
                    className={`${styles.item} ${styles[state]}`}
                    aria-current={isNow ? 'step' : undefined}
                    onClick={() => onSelect(item.step)}
                  >
                    <span className={styles.dot} aria-hidden="true" />
                    <span className={styles.itemLabel}>{item.label}</span>
                    {state === 'done' && (
                      <span className={styles.doneCheck} aria-label="완료">
                        <img src={doneCheckIcon} alt="" width={CHECK_ICON_SIZE} height={CHECK_ICON_SIZE} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className={styles.detail}>
          {/* 단계마다 그림이 바뀌면 새로 그려 등장 모션을 다시 보여 준다 */}
          <img key={String(step)} src={info?.visual ?? doneVisual} alt="" className={styles.visual} />
          <div className={styles.texts}>
            <h2 id="tutorial-title" className={styles.title}>
              {info ? info.label : '튜토리얼을 모두 마쳤어요'}
            </h2>
            <p className={styles.description}>
              {(info?.description ?? ['이제 우리 팀 첫 회의를 만들어 볼까요?', '튜토리얼은 도움말에서 언제든 다시 볼 수 있어요.']).map(
                (line) => (
                  <span key={line} className={styles.line}>
                    {line}
                  </span>
                ),
              )}
            </p>
          </div>
          <div className={styles.actions}>
            {info ? (
              <>
                <Button
                  size="md"
                  block={false}
                  onClick={() => {
                    track('tutorial_step_click', { step: info.step });
                    onGo(info.step);
                  }}
                >
                  {info.actionLabel}
                </Button>
                <button type="button" className={styles.later} onClick={close}>
                  다음에 하기
                </button>
              </>
            ) : (
              <Button size="md" block={false} onClick={onFinish}>
                넵넵 시작하기
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
