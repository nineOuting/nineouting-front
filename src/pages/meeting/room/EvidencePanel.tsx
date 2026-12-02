import checkIcon from '../../../assets/icons/check.svg';
import closeIcon from '../../../assets/icons/close.svg';
import unknownCharacter from '../../../assets/characters/unknown.svg';
import evidenceIcon from '../../../assets/icons/evidence.svg';
import pauseIcon from '../../../assets/icons/pause.svg';
import Icon from '../../../components/Icon';
import type { DecisionPoint, TranscriptLine } from '../../../types/meetingRoom';
import styles from './EvidencePanel.module.css';

const ICON_SIZE = 20;
const SMALL_ICON_SIZE = 14;
const CLOSE_ICON_SIZE = 16;
// 디자인 3848:115291 근거 부족: 넵넵 캐릭터(unknown) 96
const CHARACTER_SIZE = 96;

interface EvidencePanelProps {
  decision: DecisionPoint;
  lines: TranscriptLine[];
  onClose: () => void;
}

/**
 * REQ-125 디자인 Version02 Live_07·08 결정 근거: 결정할 사항과 근거 발언(시각 + 말)을 파란 칸으로 보여 준다.
 * 근거가 없으면 "발언이 부족해요"를 안내한다. 닫으면 실시간 전사로 돌아간다
 */
export default function EvidencePanel({ decision, lines, onClose }: EvidencePanelProps) {
  return (
    <div className={styles.panel}>
      <div className={styles.head}>
        <h2 className={styles.title}>
          {/* 디자인 EvidenceIcon (따옴표) */}
          <Icon src={evidenceIcon} size={ICON_SIZE} />
          결정 근거
        </h2>
        <button type="button" className={styles.close} aria-label="결정 근거 닫기" onClick={onClose}>
          <Icon src={closeIcon} size={CLOSE_ICON_SIZE} />
        </button>
      </div>

      {lines.length > 0 && <p className={styles.count}>근거 발언 {lines.length}</p>}
      <p className={[styles.decision, styles[decision.status]].filter(Boolean).join(' ')}>
        <span className={styles.statusIcon} aria-hidden="true">
          {decision.status === 'decided' && <Icon src={checkIcon} size={SMALL_ICON_SIZE} />}
          {(decision.status === 'undecided' || decision.status === 'decisionCheck') && <Icon src={pauseIcon} size={SMALL_ICON_SIZE - 2} />}
        </span>
        {decision.title}
      </p>
      {/* 디자인 07: 결정 내용은 가운데 카드에만 보이고 근거 창에는 넣지 않는다 (SCRUM-365) */}

      {lines.length === 0 ? (
        // MSG-028
        <div className={styles.empty}>
          {/* 예전 느낌표 아이콘 (2026-12-02 넵넵 캐릭터로 바꿈)
          <Icon src={errorIcon} size={ICON_SIZE} /> */}
          <Icon src={unknownCharacter} size={CHARACTER_SIZE} className={styles.emptyCharacter} />
          <p className={styles.emptyTitle}>결정 사항을 뒷받침할 발언이 부족해요</p>
          <p className={styles.emptyText}>
            지금까지의 발언만으로는 결정 근거를 확인하기 어려워요. 논의가 더 이어지면 자동으로 채워져요
          </p>
        </div>
      ) : (
        <>
          <ol className={styles.lines}>
            {lines.map((line) => (
              <li key={line.seq} className={styles.line}>
                <span className={styles.time}>{line.time}</span>
                <p className={styles.text}>{line.text}</p>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
