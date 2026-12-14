import { useCallback, useEffect, useRef, useState } from 'react';
import { listMaterials, type MeetingMaterial } from '../../../api/meeting';
import templateIcon from '../../../assets/icons/template.svg';
import Icon from '../../../components/Icon';
import Popover from '../../../components/Popover';
import MaterialList from '../MaterialList';
import styles from './RoomMaterialsButton.module.css';

const ICON_SIZE = 20;

interface RoomMaterialsButtonProps {
  meetingId: number;
  /** 내려받기 실패 (MSG-040 토스트) */
  onDownloadError: () => void;
}

/**
 * QA 159 회의 중 사전 자료: 머리말 [사전 자료 (N)]을 누르면 목록 창이 열리고, 줄을 누르면 원본을 내려받는다.
 * 회의 중에는 보기, 내려받기만 한다. 자료가 없으면 버튼을 숨긴다 (디자인 개선사항 회의 중 사전 자료)
 */
export default function RoomMaterialsButton({ meetingId, onDownloadError }: RoomMaterialsButtonProps) {
  const [materials, setMaterials] = useState<MeetingMaterial[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setIsOpen(false), []);

  // 처음 들어올 때, 그리고 창을 열 때마다 다시 받는다
  useEffect(() => {
    let isCurrent = true;
    listMaterials(meetingId)
      .then((items) => isCurrent && setMaterials(items))
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [meetingId, isOpen]);

  if (materials.length === 0) {
    return null;
  }

  return (
    <div className={styles.anchor}>
      <button
        ref={buttonRef}
        type="button"
        className={[styles.button, isOpen ? styles.open : ''].filter(Boolean).join(' ')}
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
      >
        <Icon src={templateIcon} size={ICON_SIZE} />
        사전 자료 ({materials.length})
      </button>
      {isOpen && (
        <Popover label="사전 자료" anchorRef={buttonRef} onClose={close} className={styles.popover}>
          <h2 className={styles.title}>사전 자료</h2>
          <MaterialList meetingId={meetingId} materials={materials} meta="uploader" onDownloadError={onDownloadError} />
        </Popover>
      )}
    </div>
  );
}
