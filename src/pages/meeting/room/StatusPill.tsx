import decidedIcon from '../../../assets/icons/status-decided.svg';
import discussingIcon from '../../../assets/icons/status-discussing.svg';
import pendingIcon from '../../../assets/icons/status-pending.svg';
import undecidedIcon from '../../../assets/icons/status-undecided.svg';
import Icon from '../../../components/Icon';
import type { AgendaStatus, DecisionStatus } from '../../../types/meetingRoom';
import styles from './StatusPill.module.css';

const ICON_SIZE = 16;

type PillTone = 'discussing' | 'decided' | 'notStarted' | 'undecided' | 'decisionCheck';

const LABELS: Record<PillTone, string> = {
  discussing: '논의중',
  decided: '결정',
  notStarted: '논의 전',
  undecided: '미결',
  decisionCheck: '결정 확인 필요',
};

const ICONS: Record<PillTone, string> = {
  discussing: discussingIcon,
  decided: decidedIcon,
  notStarted: pendingIcon,
  undecided: undecidedIcon,
  decisionCheck: discussingIcon,
};

const DECISION_TONES: Record<DecisionStatus, PillTone> = {
  decided: 'decided',
  undecided: 'undecided',
  notDiscussed: 'notStarted',
  decisionCheck: 'decisionCheck',
};

interface StatusPillProps {
  status: AgendaStatus;
  /** 실시간 요약의 현재 논의 표시는 목록보다 옅은 배경을 쓴다 */
  soft?: boolean;
}

/** REQ-086 안건 상태 표시 */
export default function StatusPill({ status, soft = false }: StatusPillProps) {
  // QA 161 상태가 없는 안건(결정할 사항 0개)은 그리지 않는다
  if (status === 'none') {
    return null;
  }
  return (
    <span className={[styles.pill, styles[status], soft ? styles.soft : ''].filter(Boolean).join(' ')}>
      <Icon src={ICONS[status]} size={ICON_SIZE} />
      {LABELS[status]}
    </span>
  );
}

// 디자인 Badge tone: 미결 warning, 논의 전 neutral, 논의 중 primary, 결정 success, 결정 확인 필요 info
const BADGE_TONES: Record<PillTone, string> = {
  discussing: styles.badgePrimary,
  decided: styles.badgeSuccess,
  notStarted: styles.badgeNeutral,
  undecided: styles.badgeWarning,
  decisionCheck: styles.badgeInfo,
};

/**
 * 디자인 Badge: 아이콘 없이 글자만, 모서리 4px. 회의 끝내기 창의 남은 안건 상태 (디자인 07 Live_17, SCRUM-365)
 */
export function StatusBadge({ status }: { status: AgendaStatus }) {
  if (status === 'none') {
    return null;
  }
  return <span className={[styles.badge, BADGE_TONES[status]].join(' ')}>{LABELS[status]}</span>;
}

/** REQ-124 결정할 사항 상태를 같은 모양으로 보여 준다 */
export function DecisionStatusPill({ status }: { status: DecisionStatus }) {
  return <StatusPill status={DECISION_TONES[status]} />;
}
