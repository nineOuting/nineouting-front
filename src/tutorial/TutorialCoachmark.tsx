import { forwardRef, type CSSProperties } from 'react';
import type { CoachmarkArrow } from './tutorialSteps';
import styles from './TutorialCoachmark.module.css';

interface TutorialCoachmarkProps {
  arrow: CoachmarkArrow;
  /** 꼬리 위치 (말풍선 가장자리에서 꼬리 가운데까지 px) */
  arrowOffset: number;
  stepLabel: string;
  title: string;
  body: string;
  hint?: string;
  /** 없으면 [다음] 없이 hint를 보여 준다 */
  nextLabel?: string;
  /** 연습 회의는 [건너뛰기] 대신 [연습 그만하기] */
  isPractice?: boolean;
  style: CSSProperties;
  onNext: () => void;
  onSkip: () => void;
}

/** QA 147 튜토리얼 말풍선 (피그마 TutorialCoachmark 4854:1342): 꼬리 방향 4가지, 다음, 건너뛰기, 안내 문구, 연습 그만하기 */
const TutorialCoachmark = forwardRef<HTMLDivElement, TutorialCoachmarkProps>(function TutorialCoachmark(
  { arrow, arrowOffset, stepLabel, title, body, hint, nextLabel, isPractice, style, onNext, onSkip },
  ref,
) {
  return (
    <div
      ref={ref}
      className={`${styles.card} ${styles[arrow]}`}
      style={{ ...style, '--arrow-offset': `${arrowOffset}px` } as CSSProperties}
      role="dialog"
      aria-labelledby="tutorial-coachmark-title"
    >
      <p className={styles.step}>{stepLabel}</p>
      <p id="tutorial-coachmark-title" className={styles.title}>
        {title}
      </p>
      <p className={styles.body}>{body}</p>
      {hint && <p className={styles.hint}>{hint}</p>}
      <div className={styles.footer}>
        {isPractice ? (
          <button type="button" className={styles.quit} onClick={onSkip}>
            연습 그만하기
          </button>
        ) : (
          <button type="button" className={styles.skip} onClick={onSkip}>
            건너뛰기
          </button>
        )}
        {nextLabel && (
          <button type="button" className={styles.next} onClick={onNext}>
            {nextLabel}
          </button>
        )}
      </div>
      <span className={styles.arrow} aria-hidden="true" />
    </div>
  );
});

export default TutorialCoachmark;
