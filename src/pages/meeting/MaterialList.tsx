import { listMaterials, type MaterialSearchStatus, type MeetingMaterial } from '../../api/meeting';
import closeIcon from '../../assets/icons/close-sm.svg';
import downloadIcon from '../../assets/icons/download-sm.svg';
// 디자인 MaterialItem FileIcon: PDF, Word, 텍스트는 PdfIcon, Excel, CSV는 TableIcon (개선사항 QA 149, 159)
import fileIcon from '../../assets/icons/pdf.svg';
import tableIcon from '../../assets/icons/record-table.svg';
import Icon from '../../components/Icon';
import { formatSize } from '../../utils/documentTypes';
import styles from './MaterialList.module.css';

const ICON_SIZE = 20;

/**
 * REQ-187 검색 상태 (MSG-078~080, 디자인 06 상태 모음 "사전 자료 AI 검색 상태").
 * 검색 가능, 준비 중은 크기 옆에 짧게, 안 되는 것은 크기 대신 이유를 문장으로 보여 준다
 */
const SEARCH_STATUS: Record<MaterialSearchStatus, { text: string; isWarning?: boolean }> = {
  PREPARING: { text: '검색 준비 중…' },
  READY: { text: '검색 가능' },
  // MSG-078
  UNREADABLE: { text: '읽을 수 없는 파일이에요. 파일 형식을 확인해 주세요.', isWarning: true },
  // MSG-079
  TOO_LARGE: { text: '내용이 약 100쪽을 넘어 AI 검색에서 빠졌어요.', isWarning: true },
  // MSG-080
  FAILED: { text: 'AI 검색 준비에 실패했어요. 파일을 지우고 다시 올려 주세요.', isWarning: true },
};

const TABLE_TYPES = ['xlsx', 'csv'];

function iconOf(fileName: string) {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  return TABLE_TYPES.includes(extension) ? tableIcon : fileIcon;
}

/**
 * 원본 내려받기 (QA 149, 159 공통 기준). 내려받기 주소는 1시간만 쓸 수 있어서 누를 때 목록을 다시 받아 새 주소로 연다.
 * 저장소(S3)가 원래 이름으로 저장하게 응답한다
 */
async function download(meetingId: number, materialId: number) {
  const fresh = await listMaterials(meetingId);
  const url = fresh.find((material) => material.materialId === materialId)?.downloadUrl;
  if (!url) {
    throw new Error('사전 자료가 없어요');
  }
  const link = document.createElement('a');
  link.href = url;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
}

interface MaterialListProps {
  meetingId: number;
  materials: MeetingMaterial[];
  /** search: 크기 옆에 AI 검색 상태 (회의 전), uploader: 크기 옆에 올린 사람 (회의 중, 회의 뒤) */
  meta: 'search' | 'uploader';
  /** 회의 전에 올린 사람만 지운다. 없으면 마우스를 올렸을 때 내려받기 아이콘을 보여 준다 */
  onRemove?: (material: MeetingMaterial) => void;
  /** 내려받기 실패 (MSG-040 토스트) */
  onDownloadError: () => void;
  className?: string;
}

/** 디자인 MaterialItem 목록: 파일 줄을 누르면 원본을 내려받는다 */
export default function MaterialList({ meetingId, materials, meta, onRemove, onDownloadError, className }: MaterialListProps) {
  return (
    <ul className={[styles.list, className].filter(Boolean).join(' ')}>
      {materials.map((material) => {
        const status = meta === 'search' && material.searchStatus ? SEARCH_STATUS[material.searchStatus] : undefined;
        const detail = meta === 'uploader' ? material.uploadedBy?.name : status?.text;
        return (
          <li key={material.materialId} className={styles.item}>
            <button
              type="button"
              className={styles.file}
              title={material.fileName}
              aria-label={`${material.fileName} 내려받기`}
              onClick={() => void download(meetingId, material.materialId).catch(onDownloadError)}
            >
              <Icon src={iconOf(material.fileName)} size={ICON_SIZE} className={styles.fileIcon} />
              <span className={styles.texts}>
                <span className={styles.name}>{material.fileName}</span>
                {status?.isWarning ? (
                  <span className={styles.warning}>{status.text}</span>
                ) : (
                  <span className={styles.meta}>
                    {formatSize(material.size)}
                    {detail && ` · ${detail}`}
                  </span>
                )}
              </span>
              {!onRemove && <Icon src={downloadIcon} size={ICON_SIZE} className={styles.downloadIcon} />}
            </button>
            {onRemove && (
              <button
                type="button"
                className={styles.remove}
                aria-label={`${material.fileName} 삭제`}
                onClick={() => onRemove(material)}
              >
                <Icon src={closeIcon} size={ICON_SIZE} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
