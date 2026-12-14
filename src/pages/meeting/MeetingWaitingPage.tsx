import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import { errorMessage, isApiError } from '../../api/client';
import {
  cancelMeeting,
  chooseMeetingTemplate,
  getMeetingDetail,
  discardPendingAgenda,
  listPendingAgendas,
  restorePendingAgenda,
  MEETING_ERROR_CODES,
  PENDING_AGENDA_UNAVAILABLE_MESSAGE,
  startMeeting,
  toMeeting,
  updateMeeting,
} from '../../api/meeting';
import { listMinutesTemplates, setTemplateFavorite } from '../../api/minutes';
import { getMe } from '../../api/user';
import { getFolder, getWorkspace, listFolderMemberDetails, listFolderMembers } from '../../api/workspace';
import checkIcon from '../../assets/icons/check-sm.svg';
import chevronLeftIcon from '../../assets/icons/chevron-left.svg';
import chevronRightIcon from '../../assets/icons/chevron-right-sm.svg';
import deleteIcon from '../../assets/icons/delete.svg';
import editIcon from '../../assets/icons/edit.svg';
import errorIcon from '../../assets/icons/error.svg';
import groupAddIcon from '../../assets/icons/group-add.svg';
import locationIcon from '../../assets/icons/location.svg';
import moreIcon from '../../assets/icons/more-vert.svg';
import playIcon from '../../assets/icons/play.svg';
import scheduleIcon from '../../assets/icons/schedule.svg';
import AppLayout from '../../components/AppLayout';
import Button from '../../components/Button';
import ConfirmDialog from '../../components/ConfirmDialog';
import Icon from '../../components/Icon';
import Skeleton from '../../components/Skeleton';
import Toast, { type ToastMessage } from '../../components/Toast';
import type { Meeting, MeetingStatus, Member, MinutesTemplate, PendingAgenda } from '../../types/meeting';
import { backToOf, formatMeetingSchedule, formatShortDateTime } from '../../utils/meetingFormat';
import { toastFromState } from '../../utils/toastState';
import { pendingAgendasFor, withCarriedOverDates } from '../../utils/pendingAgenda';
import { orderTemplates } from '../../utils/templateOrder';
import ActionMenu from '../workspace/ActionMenu';
import AgendaBoard from './AgendaBoard';
import ConsentModal from './ConsentModal';
import MeetingMaterials from './MeetingMaterials';
import MemberPickerMenu from './MemberPickerMenu';
import MicPermissionDialog from './MicPermissionDialog';
import MinutesCheck from './MinutesCheck';
import TrackView from '../../components/TrackView';
import StartingModal from './StartingModal';
import TemplateDetailModal from './TemplateDetailModal';
import TemplateGalleryModal from './TemplateGalleryModal';
import AccessNotice from '../../components/AccessNotice';
import { accessNoticeOf, type AccessNoticeKind } from '../../utils/accessNotice';
import styles from './MeetingWaitingPage.module.css';
import Avatar from '../../components/Avatar';

// 불러오는 동안 오른쪽 패널(참여자, 회의록 설정, 사전 자료) 자리 높이
const LOADING_SIDE_SECTIONS = [136, 96, 56];

const ICON_SIZE = 20;
const BACK_ICON_SIZE = 24;
const HEADER_AVATAR_COUNT = 4;
const SMALL_ICON_SIZE = 16;
const START_FAILED_MESSAGE = '회의를 시작하지 못했어요. 잠시 후 다시 시도해 주세요.';

type TemplateModalState = { view: 'gallery' } | { view: 'detail'; index: number };
type OpenMenu = 'attendee' | 'writer' | 'more';

const STATUS_LABELS: Record<MeetingStatus, string> = {
  SCHEDULED: '회의 예정',
  IN_PROGRESS: '회의 중',
  FINISHED: '회의 종료',
  CANCELLED: '취소된 회의',
};

/**
 * 상단 준비 상태 (REQ-076, 130). 필수 정보가 다 있어도 회의록 작성자가 아니면 시작할 수 없다고 알린다
 * (디자인 06 상태 모음 "회의록 작성자가 아닌 참석자 화면")
 */
function readinessMessage(hasAgenda: boolean, hasWriter: boolean, writerName: string | null) {
  if (hasAgenda && hasWriter) {
    return writerName ? `회의록 작성자(${writerName})만 회의를 시작할 수 있어요` : '필수 정보를 모두 입력했어요';
  }
  if (!hasAgenda && !hasWriter) {
    return '안건과 회의록 작성자를 정해 주세요';
  }
  return hasAgenda ? '회의록 작성자를 선택해 주세요' : '안건을 추가해 주세요';
}

/** 목적격 조사: 마지막 글자에 받침이 있으면 "을", 없으면 "를" (한글이 아니면 "을") */
function objectParticle(word: string) {
  const last = word.trim().charCodeAt(word.trim().length - 1);
  const isHangul = last >= 0xac00 && last <= 0xd7a3;
  return isHangul && (last - 0xac00) % 28 === 0 ? '를' : '을';
}

function minutesBetween(startTime: string, endTime: string) {
  const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  return startTime && endTime ? toMinutes(endTime) - toMinutes(startTime) : undefined;
}

function MemberAvatar({ member }: { member: Member }) {
  return <Avatar url={member.profileImageUrl} alt={member.name} className={styles.avatar} />;
}

/** REQ-064, 073~077, 122~123 회의 대기 화면 */
export default function MeetingWaitingPage() {
  const navigate = useNavigate();
  // 들어온 화면(홈, 아카이브 등)이 넘긴 돌아갈 곳. 없으면 프로젝트 폴더로 (SCRUM-366)
  const location = useLocation();
  const backTo = backToOf(location.state);
  const { meetingId } = useParams();
  // 피그마 MeetingWaiting_EditAgenda: 안건을 고치는 동안에는 [회의 시작하기]를 막는다
  const [isEditingAgenda, setIsEditingAgenda] = useState(false);
  // MSG-130 작성자가 아닐 때 양식 줄 툴팁: 마우스를 올리거나 누르면 뜬다 (디자인 06 상태 모음, SCRUM-410)
  const [isTemplateTipOpen, setIsTemplateTipOpen] = useState(false);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [myId, setMyId] = useState<number>();
  const [folderMembers, setFolderMembers] = useState<Member[]>([]);
  const [emails, setEmails] = useState<Record<number, string>>({});
  const [pendingAgendas, setPendingAgendas] = useState<PendingAgenda[]>([]);
  // 창으로 돌아와 회의를 다시 받을 때 안건 날짜를 맞추는 데 쓴다
  const pendingAgendasRef = useRef<PendingAgenda[]>([]);
  useEffect(() => {
    pendingAgendasRef.current = pendingAgendas;
  }, [pendingAgendas]);
  // REQ-123 내가 쓸 수 있는 회의록 양식 (기본 양식 + 내 양식)과 즐겨찾기 표시
  const [templates, setTemplates] = useState<MinutesTemplate[]>([]);
  // REQ-199 이 회의 워크스페이스에서 정한 양식. null이면 서비스 기본 양식, undefined면 아직 모름
  const [workspaceTemplateId, setWorkspaceTemplateId] = useState<number | null>();
  // 양식 선택 창 설명에 넣는 워크스페이스 이름 (디자인 06 "양식 선택 · 워크스페이스 기본 먼저")
  const [workspaceName, setWorkspaceName] = useState('');
  // 양식 창을 열 때 정한 순서 (양식 ID). 창이 열린 동안 별표를 눌러도 순서는 그대로 둔다
  const [templateOrder, setTemplateOrder] = useState<number[]>([]);
  const [openMenu, setOpenMenu] = useState<OpenMenu | null>(null);
  const [templateModal, setTemplateModal] = useState<TemplateModalState | null>(null);
  const [isConsentOpen, setIsConsentOpen] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  // REQ-002 회의명 위 경로 (폴더 > 회의 상세)
  const [folderName, setFolderName] = useState('');
  // REQ-078 마이크 권한 안내 창 (MSG-065, MSG-066)
  const [micDialog, setMicDialog] = useState<'request' | 'denied' | null>(null);
  const [isCheckingMic, setIsCheckingMic] = useState(false);
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false);
  // REQ-205, 206 권한 없는 회의, 삭제된 회의 링크
  const [accessNotice, setAccessNotice] = useState<AccessNoticeKind | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [materialCount, setMaterialCount] = useState(0);
  // 회의록 편집에서 저장하고 돌아오면 안내를 띄운다 (QA 134)
  const [toast, setToast] = useState<ToastMessage | null>(() => toastFromState(location.state));
  const [isMinutesConfirmed, setIsMinutesConfirmed] = useState(false);
  const closeToast = useCallback(() => setToast(null), []);
  const closeMenu = useCallback(() => setOpenMenu(null), []);
  const showError = useCallback((text: string) => setToast({ text, variant: 'error' }), []);
  const attendeeAnchorRef = useRef<HTMLButtonElement>(null);
  const writerAnchorRef = useRef<HTMLButtonElement>(null);
  const moreAnchorRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let isCurrent = true;
    const load = async () => {
      const loaded = toMeeting(await getMeetingDetail(meetingId ?? ''));
      const [members, pending, folder, me, templateList] = await Promise.all([
        listFolderMembers(loaded.folderId),
        listPendingAgendas(loaded.folderId),
        getFolder(loaded.folderId).catch(() => null),
        getMe().catch(() => null),
        listMinutesTemplates().catch(() => []),
      ]);
      if (!isCurrent) {
        return;
      }
      setFolderName(folder?.name ?? '');
      // 작성자·참여자 고르기 목록에 이메일을 함께 보여 준다 (없어도 이름으로 고를 수 있다)
      listFolderMemberDetails(loaded.folderId)
        .then((details) => isCurrent && setEmails(Object.fromEntries(details.map(({ userId, email }) => [userId, email]))))
        .catch(() => undefined);
      // 양식 창 맨 앞에 둘 워크스페이스 양식 (못 불러오면 즐겨찾기 → 나머지 순서만)
      if (folder) {
        getWorkspace(folder.workspaceId)
          .then(({ defaultTemplateId, name }) => {
            if (isCurrent) {
              setWorkspaceTemplateId(defaultTemplateId);
              setWorkspaceName(name);
            }
          })
          .catch(() => undefined);
      }
      setMyId(me?.userId);
      const usable = pendingAgendasFor(pending, loaded.meetingId);
      setFolderMembers(members);
      setPendingAgendas(usable);
      setTemplates(
        templateList.map(({ templateId, name, description, favorite, isDefault, items, layout }) => ({
          templateId,
          name,
          description,
          isFavorite: favorite,
          isDefault,
          items,
          layout,
        })),
      );
      setMeeting({ ...loaded, agendas: withCarriedOverDates(loaded.agendas, usable) });
    };
    load().catch((error: unknown) => {
      if (isCurrent) {
        const notice = accessNoticeOf(error);
        if (notice) {
          setAccessNotice(notice);
        } else {
          setToast({ text: errorMessage(error), variant: 'error' });
        }
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [meetingId]);

  // 다른 사람이 바꾼 내용(작성자가 고른 양식, 안건, 참여자, 회의 시작)을 창으로 돌아올 때 다시 받는다.
  // 이 화면은 실시간 연결이 없어 새로고침 전까지 예전 정보가 보였다. 편집 중이거나 창·메뉴가 열려 있으면 건너뛴다 (SCRUM-410)
  const isBusyRef = useRef(false);
  useEffect(() => {
    isBusyRef.current = isEditingAgenda || templateModal !== null || openMenu !== null;
  }, [isEditingAgenda, templateModal, openMenu]);
  useEffect(() => {
    if (!meetingId) {
      return undefined;
    }
    let isCurrent = true;
    const refresh = () => {
      if (document.visibilityState !== 'visible' || isBusyRef.current) {
        return;
      }
      getMeetingDetail(meetingId)
        .then((detail) => {
          if (isCurrent && !isBusyRef.current) {
            const loaded = toMeeting(detail);
            setMeeting((prev) => prev && { ...loaded, agendas: withCarriedOverDates(loaded.agendas, pendingAgendasRef.current) });
          }
        })
        .catch(() => undefined);
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      isCurrent = false;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [meetingId]);

  if (accessNotice) {
    return (
      <AppLayout className={styles.page} variant="compact">
        <AccessNotice kind={accessNotice} />
        {/* 회의 정보 수정 창 (하위 라우트 edit) */}
        <Outlet />
      </AppLayout>
    );
  }
  if (!meeting) {
    // 불러오는 동안에도 접힌 메뉴로 그린다 (같은 AppLayout이 이어서 쓰여 메뉴 열림 상태가 남는다).
    // 빈 화면이었다가 한꺼번에 나타나며 번쩍이지 않게, 상단 바·본문·오른쪽 패널 자리를 회색으로 그린다 (SCRUM-410)
    return (
      <AppLayout
        className={styles.page}
        variant="compact"
        header={
          <div className={styles.topBar} aria-hidden="true">
            <div className={styles.topLeft}>
              <Skeleton width={24} height={24} />
              <Skeleton width={200} height={24} />
            </div>
          </div>
        }
      >
        {toast && <Toast message={toast} onClose={closeToast} />}
        <div className={styles.columns} aria-busy="true">
          <div className={styles.main}>
            <div className={styles.titleBlock}>
              <Skeleton width={200} height={32} />
              <Skeleton width={280} height={20} />
            </div>
            <Skeleton height={420} />
          </div>
          <aside className={styles.side} aria-hidden="true">
            {LOADING_SIDE_SECTIONS.map((height, index) => (
              <section key={index} className={styles.sideSection}>
                <Skeleton width={120} height={24} />
                <Skeleton height={height} />
              </section>
            ))}
          </aside>
        </div>
        {/* 회의 정보 수정 창 (하위 라우트 edit) */}
        <Outlet />
      </AppLayout>
    );
  }
  if (meeting.status === 'IN_PROGRESS') {
    return <Navigate to={`/meetings/${meeting.meetingId}/room`} replace />;
  }

  const isScheduled = meeting.status === 'SCHEDULED';
  // REQ-175 회의가 끝나면 이 화면이 회의록 확인 화면으로 바뀐다 (디자인 Page 9 08 회의록 확인)
  const isFinished = meeting.status === 'FINISHED';
  const isAttendee = meeting.attendees.some(({ userId }) => userId === myId);
  // REQ-130 회의 시작 전에는 참석자만 안건, 참여자, 작성자를 고친다. 참석자가 아닌 폴더 멤버는 보기만 한다
  const canEdit = isScheduled && isAttendee;
  const isReady = isScheduled && meeting.agendas.length > 0 && Boolean(meeting.writer);
  // REQ-076 회의록 작성자만 시작한다. 다른 참석자는 버튼을 막고 이유를 보여 준다
  const isWriter = meeting.writer?.userId === myId;
  const canStart = isReady && isWriter && !isEditingAgenda;
  const selectedTemplate = templates.find(({ templateId }) => templateId === meeting.templateId);
  // 고른 양식 이름: 내 목록에 있으면 지금 이름, 없으면(작성자의 개인 양식) 고를 때 저장한 이름 (SCRUM-419)
  const selectedTemplateName = selectedTemplate?.name ?? meeting.templateName;
  // 창을 열 때 정한 순서대로. 별표 상태는 templates에서 바로 읽는다
  const orderedTemplates = templateOrder.flatMap((id) => templates.filter(({ templateId }) => templateId === id));
  // 워크스페이스 기본 양식: 워크스페이스에 정해 둔 양식, 없으면 서비스 기본 양식 (순서를 정할 때와 같은 기준) (SCRUM-410)
  const workspaceDefaultId = workspaceTemplateId ?? templates.find(({ isDefault }) => isDefault)?.templateId;
  const workspaceDefaultTemplate = templates.find(({ templateId }) => templateId === workspaceDefaultId);
  // REQ-140 회의록 양식은 회의록 작성자만 고른다. 다른 사람은 작성자가 고른 양식 이름만 본다 (SCRUM-410)
  const canChooseTemplate = isScheduled && isWriter;
  const openTemplateGallery = () => {
    setTemplateOrder(orderTemplates(templates, workspaceTemplateId).map(({ templateId }) => templateId));
    setTemplateModal({ view: 'gallery' });
  };

  /** REQ-064, 122 안건·참석자·회의록 작성자는 바꾸는 즉시 저장한다. 실패하면 되돌린다 */
  /** 남은 안건 휴지통. 폴더의 남은 안건에서 버리고, [되돌리기]로 다시 살린다 */
  const discardPending = async (pending: PendingAgenda) => {
    const { folderId } = meeting;
    try {
      await discardPendingAgenda(folderId, pending.id);
    } catch (error) {
      const text = isApiError(error, MEETING_ERROR_CODES.pendingAgendaUnavailable) ? PENDING_AGENDA_UNAVAILABLE_MESSAGE : errorMessage(error);
      setToast({ text, variant: 'error' });
      return;
    }
    setPendingAgendas((prev) => prev.filter(({ id }) => id !== pending.id));
    const undo = async () => {
      try {
        await restorePendingAgenda(folderId, pending.id);
        setPendingAgendas((prev) => (prev.some(({ id }) => id === pending.id) ? prev : [...prev, pending]));
      } catch (error) {
        setToast({ text: errorMessage(error), variant: 'error' });
      }
    };
    setToast({ text: '남은 안건에서 삭제했어요', variant: 'info', action: { label: '되돌리기', onClick: undo } });
  };

  const saveMeeting = async (patch: Partial<Meeting>): Promise<boolean> => {
    const before = meeting;
    const next = { ...meeting, ...patch };
    setMeeting(next);
    try {
      const saved = await updateMeeting(next);
      setMeeting(
        (prev) =>
          prev && {
            ...saved,
            agendas: withCarriedOverDates(saved.agendas, pendingAgendas),
            materials: prev.materials,
          },
      );
      return true;
    } catch (error) {
      setMeeting(before);
      setToast({ text: errorMessage(error), variant: 'error' });
      return false;
    }
  };

  const toggleMenu = (menu: OpenMenu) => setOpenMenu((current) => (current === menu ? null : menu));

  const addAttendee = (member: Member) => {
    if (!meeting.attendees.some(({ userId }) => userId === member.userId)) {
      void saveMeeting({ attendees: [...meeting.attendees, member] });
    }
  };

  /** REQ-123 고른 양식은 바로 저장한다. 회의를 마무리하면 이 양식으로 회의록을 만든다. 실패하면 되돌린다 */
  const chooseTemplate = async (templateId: number) => {
    const before = { templateId: meeting.templateId, templateName: meeting.templateName };
    const templateName = templates.find((template) => template.templateId === templateId)?.name;
    setMeeting((prev) => prev && { ...prev, templateId, templateName });
    try {
      await chooseMeetingTemplate(meeting.meetingId, templateId, templateName);
    } catch (error) {
      setMeeting((prev) => prev && { ...prev, ...before });
      setToast({ text: errorMessage(error), variant: 'error' });
    }
  };

  /** REQ-123 즐겨찾기는 나만 보는 표시라 참석자가 아니어도 된다. 실패하면 되돌린다 */
  const toggleFavorite = async (templateId: number) => {
    const target = templates.find((template) => template.templateId === templateId);
    if (!target) {
      return;
    }
    const flip = (isFavorite: boolean) =>
      setTemplates((prev) =>
        prev.map((template) => (template.templateId === templateId ? { ...template, isFavorite } : template)),
      );
    flip(!target.isFavorite);
    try {
      await setTemplateFavorite(templateId, !target.isFavorite);
    } catch (error) {
      flip(target.isFavorite);
      setToast({ text: errorMessage(error), variant: 'error' });
    }
  };

  /** REQ-077 동의하면 마이크 권한을 확인한다. 처음이면 먼저 안내하고(MSG-065), 꺼져 있으면 켜는 방법을 알려 준다(MSG-066) */
  const start = async () => {
    setIsConsentOpen(false);
    const state = await navigator.permissions
      ?.query({ name: 'microphone' as PermissionName })
      .then((status) => status.state)
      .catch(() => 'prompt' as const);
    if (state === 'granted') {
      await requestMicAndStart();
    } else {
      setMicDialog(state === 'denied' ? 'denied' : 'request');
    }
  };

  /** 브라우저에 마이크 권한을 요청한다. 녹음은 회의 진행 화면에서 시작한다 */
  const requestMicAndStart = async () => {
    setIsCheckingMic(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
    } catch {
      setIsCheckingMic(false);
      setMicDialog('denied');
      return;
    }
    setIsCheckingMic(false);
    setMicDialog(null);
    setIsStarting(true);
    try {
      await startMeeting(meeting.meetingId);
    } catch (error) {
      // 다른 탭에서 이미 시작했으면 그대로 회의방으로 들어간다
      if (!isApiError(error, MEETING_ERROR_CODES.alreadyStarted)) {
        setIsStarting(false);
        // 디자인 MeetingWaiting_StartFailed: 위쪽 알림 + 다시 시도
        setToast({
          text: isApiError(error) ? errorMessage(error) : START_FAILED_MESSAGE,
          variant: 'error',
          action: { label: '다시 시도', onClick: () => setIsConsentOpen(true) },
        });
        return;
      }
    }
    navigate(`/meetings/${meeting.meetingId}/room`);
  };

  const cancel = async () => {
    setIsCancelDialogOpen(false);
    try {
      await cancelMeeting(meeting.meetingId);
      navigate('/home', { replace: true });
    } catch (error) {
      setToast({ text: errorMessage(error), variant: 'error' });
    }
  };

  const duration = minutesBetween(meeting.startTime, meeting.endTime);
  const headerAvatars = meeting.attendees.slice(0, HEADER_AVATAR_COUNT);
  const moreItems = canEdit
    ? [
        {
          label: '회의 정보 수정',
          icon: editIcon,
          onSelect: () => navigate(`/meetings/${meeting.meetingId}/edit`, { state: { meeting, backTo } }),
        },
        { label: '회의 삭제', icon: deleteIcon, isDanger: true, onSelect: () => setIsCancelDialogOpen(true) },
      ]
    : [];

  // 디자인 Version02 MeetingWaiting 상단 바: 뒤로 가기, 회의명, 참여자 얼굴 / 준비 상태, 회의 시작하기
  const header = (
    <div className={styles.topBar}>
      <div className={styles.topLeft}>
        <button
          type="button"
          className={styles.iconButton}
          aria-label={backTo ? '이전 화면으로 돌아가기' : '프로젝트 폴더로 돌아가기'}
          title={backTo ? undefined : folderName || undefined}
          onClick={() => navigate(backTo ?? `/folders/${meeting.folderId}`)}
        >
          <Icon src={chevronLeftIcon} size={BACK_ICON_SIZE} />
        </button>
        <span className={styles.topTitle}>{meeting.title}</span>
        <span className={styles.topAvatars} aria-label={`참여자 ${meeting.attendees.length}명`}>
          {headerAvatars.map((member) => (
            <MemberAvatar key={member.userId} member={member} />
          ))}
        </span>
      </div>
      {isFinished && meeting.finishedAt && !isMinutesConfirmed && (
        <p className={styles.finishedAt}>회의 끝남 · {formatShortDateTime(meeting.finishedAt)}</p>
      )}
      {isScheduled && (
        <div className={styles.topRight}>
          <p className={[styles.readiness, isReady ? styles.ready : styles.notReady].join(' ')}>
            <Icon src={isReady ? checkIcon : errorIcon} size={SMALL_ICON_SIZE} />
            {readinessMessage(meeting.agendas.length > 0, Boolean(meeting.writer),
              isWriter ? null : (meeting.writer?.name ?? '알 수 없음'))}
          </p>
          <Button size="md" disabled={!canStart || isStarting} onClick={() => setIsConsentOpen(true)} data-gtm="nn_meeting_start">
            <Icon src={playIcon} size={ICON_SIZE} />
            {isStarting ? '회의 준비 중' : '회의 시작하기'}
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <AppLayout className={styles.page} variant="compact" header={header}>
      {/* 베타 테스트: 회의 대기와 회의록 확인은 주소가 같아 열람을 따로 보낸다 */}
      <TrackView name={isFinished ? 'nn_view_minutes_check' : 'nn_view_meeting_waiting'} />
      {toast && <Toast message={toast} onClose={closeToast} />}

      <div className={styles.columns}>
        <div className={styles.main}>
          {isFinished ? (
            <MinutesCheck
              meeting={meeting}
              myId={myId}
              onConfirmedChange={setIsMinutesConfirmed}
              onError={showError}
            />
          ) : (
            <>
          <div className={styles.head}>
            <div className={styles.titleBlock}>
              <div className={styles.titleRow}>
                <h1 className={styles.title}>오늘 논의할 안건</h1>
                <span className={styles.badge}>{STATUS_LABELS[meeting.status]}</span>
              </div>
              <div className={styles.metaRow}>
                <span className={styles.meta}>
                  <Icon src={scheduleIcon} size={SMALL_ICON_SIZE} className={styles.mutedIcon} />
                  {formatMeetingSchedule(meeting.date, meeting.startTime, meeting.endTime)}
                </span>
                {meeting.location && (
                  <span className={styles.meta}>
                    <Icon src={locationIcon} size={SMALL_ICON_SIZE} className={styles.mutedIcon} />
                    {meeting.location}
                  </span>
                )}
              </div>
            </div>
            {moreItems.length > 0 && (
              <div className={styles.menuAnchor}>
                <button
                  ref={moreAnchorRef}
                  type="button"
                  className={[styles.iconButton, openMenu === 'more' ? styles.iconButtonActive : ''].filter(Boolean).join(' ')}
                  aria-label="회의 더보기"
                  aria-haspopup="menu"
                  aria-expanded={openMenu === 'more'}
                  onClick={() => toggleMenu('more')}
                >
                  <Icon src={moreIcon} size={ICON_SIZE} />
                </button>
                {openMenu === 'more' && (
                  <ActionMenu
                    label="회의 더보기"
                    anchorRef={moreAnchorRef}
                    className={styles.moreMenu}
                    items={moreItems.map((item) => ({
                      ...item,
                      onSelect: () => {
                        closeMenu();
                        item.onSelect();
                      },
                    }))}
                    onClose={closeMenu}
                  />
                )}
              </div>
            )}
          </div>

          {meeting.status === 'CANCELLED' && <p className={styles.cancelled}>취소된 회의예요</p>}

          <AgendaBoard
            agendas={meeting.agendas}
            pendingAgendas={pendingAgendas}
            canEdit={canEdit}
            durationMinutes={duration}
            onSave={(agendas) => saveMeeting({ agendas })}
            onCarryOver={(_, undo) =>
              setToast({ text: '이번 회의 안건에 추가했어요', variant: 'success', action: { label: '되돌리기', onClick: undo } })
            }
            onDiscardPending={discardPending}
            onEditingChange={setIsEditingAgenda}
          />
            </>
          )}
        </div>

        <aside className={styles.side}>
          <section className={styles.sideSection}>
            <div className={`${styles.sideHead} ${styles.menuAnchor}`}>
              <h2 className={styles.sideTitle}>참여자 {meeting.attendees.length}명</h2>
              {canEdit && (
                <button
                  ref={attendeeAnchorRef}
                  type="button"
                  className={styles.iconButton}
                  aria-label="참여자 추가"
                  aria-haspopup="listbox"
                  aria-expanded={openMenu === 'attendee'}
                  onClick={() => toggleMenu('attendee')}
                >
                  <Icon src={groupAddIcon} size={ICON_SIZE} />
                </button>
              )}
              {openMenu === 'attendee' && (
                <MemberPickerMenu
                  title="참여자 추가"
                  emptyText="추가할 폴더 멤버가 없어요"
                  anchorRef={attendeeAnchorRef}
                  className={styles.sideMenu}
                  members={folderMembers.filter(({ userId }) => !meeting.attendees.some((member) => member.userId === userId))}
                  selectedIds={[]}
                  emails={emails}
                  footnote="같은 폴더 멤버만 추가할 수 있어요"
                  onSelect={addAttendee}
                  onClose={closeMenu}
                />
              )}
            </div>
            <ul className={styles.attendeeList}>
              {meeting.attendees.map((member) => (
                <li key={member.userId} className={styles.attendeeRow}>
                  <MemberAvatar member={member} />
                  <span className={styles.attendeeName}>{member.name}</span>
                  <span className={styles.attendeeRole}>
                    {member.userId === meeting.writer?.userId ? '회의록 작성자' : '참여자'}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {isFinished ? (
            // 끝난 회의는 보기만 한다: 회의록 양식, 작성자
            <section className={styles.sideSection}>
              <h2 className={styles.sideTitle}>회의록 정보</h2>
              <dl className={styles.settingsCard}>
                <div className={styles.infoRow}>
                  <dt className={styles.settingLabel}>회의록 양식</dt>
                  <dd className={styles.settingValue}>{selectedTemplateName ?? '기본 회의록'}</dd>
                </div>
                <div className={styles.infoRow}>
                  <dt className={styles.settingLabel}>회의록 작성자</dt>
                  <dd className={styles.settingValue}>{meeting.writer?.name ?? '-'}</dd>
                </div>
              </dl>
            </section>
          ) : (
          <section className={styles.sideSection}>
            <h2 className={styles.sideTitle}>회의록 설정</h2>
            <div className={styles.settingsCard}>
              <div className={styles.templateRow}>
              {/* 작성자가 아니면 회색 줄. disabled 대신 aria-disabled로 눌렀을 때 툴팁을 띄운다 */}
              <button
                type="button"
                className={[styles.settingRow, canChooseTemplate ? '' : styles.settingRowLocked].filter(Boolean).join(' ')}
                aria-disabled={!canChooseTemplate}
                aria-describedby={!canChooseTemplate && isTemplateTipOpen ? 'template-locked-tip' : undefined}
                onClick={canChooseTemplate ? openTemplateGallery : () => setIsTemplateTipOpen(true)}
                onMouseEnter={canChooseTemplate ? undefined : () => setIsTemplateTipOpen(true)}
                onMouseLeave={() => setIsTemplateTipOpen(false)}
                onBlur={() => setIsTemplateTipOpen(false)}
              >
                {/* 디자인 SettingRow: 라벨 "회의록 양식" + 고른 양식 이름 (작성자 줄과 같은 모양) */}
                <span className={styles.settingLabel}>회의록 양식</span>
                {canChooseTemplate ? (
                  <span className={selectedTemplateName ? styles.settingValue : styles.settingPlaceholder}>
                    {selectedTemplateName ?? '선택해 주세요'}
                  </span>
                ) : (
                  // 작성자가 아직 고르지 않았으면 실제로 쓰일 워크스페이스 기본 양식 이름. 작성자의 개인 양식은 회의에 저장된 이름으로
                  // 보여 준다 (SCRUM-419). 이름 저장 전에 고른 회의는 이름을 알 수 없어 틀린 이름 대신 "작성자가 고른 양식"
                  <span className={styles.settingValue}>
                    {meeting.templateId === undefined
                      ? (workspaceDefaultTemplate?.name ?? '-')
                      : (selectedTemplateName ?? '작성자가 고른 양식')}
                  </span>
                )}
                {canChooseTemplate && <Icon src={chevronRightIcon} size={SMALL_ICON_SIZE} className={styles.mutedIcon} />}
              </button>
              {!canChooseTemplate && isTemplateTipOpen && (
                <span id="template-locked-tip" role="tooltip" className={styles.templateTip}>
                  회의록 양식은 회의록 작성자만 바꿀 수 있어요
                </span>
              )}
              </div>
              <div className={styles.menuAnchor}>
                <button
                  ref={writerAnchorRef}
                  type="button"
                  className={styles.settingRow}
                  aria-haspopup="listbox"
                  aria-expanded={openMenu === 'writer'}
                  disabled={!canEdit}
                  onClick={() => toggleMenu('writer')}
                >
                  <span className={styles.settingLabel}>회의록 작성자</span>
                  <span className={meeting.writer ? styles.settingValue : styles.settingPlaceholder}>
                    {meeting.writer?.name ?? '선택해 주세요'}
                  </span>
                  <Icon src={chevronRightIcon} size={SMALL_ICON_SIZE} className={styles.mutedIcon} />
                </button>
                {openMenu === 'writer' && (
                  <MemberPickerMenu
                    title="회의 참석자"
                    emptyText="회의 참여자를 먼저 추가해 주세요"
                    anchorRef={writerAnchorRef}
                    className={styles.writerMenu}
                    members={meeting.attendees}
                    selectedIds={meeting.writer ? [meeting.writer.userId] : []}
                    emails={emails}
                    footnote="회의록 작성자는 참석자 중 한 명이에요"
                    onSelect={(member) => {
                      void saveMeeting({ writer: member });
                      closeMenu();
                    }}
                    onClose={closeMenu}
                  />
                )}
              </div>
            </div>
          </section>
          )}

          <section className={styles.sideSection}>
            <div className={styles.sideHead}>
              {/* 회의록 확인 화면은 개수 없이 "사전 자료" (디자인 개선사항 QA 149) */}
              <h2 className={styles.sideTitle}>사전 자료{!isFinished && materialCount > 0 ? ` ${materialCount}` : ''}</h2>
              {isAttendee && isScheduled && (
                <button type="button" className={styles.linkButton} onClick={() => setIsUploadOpen(true)}>
                  올리기
                </button>
              )}
            </div>
            <MeetingMaterials
              meetingId={meeting.meetingId}
              canUpload={isAttendee && isScheduled}
              isUploadOpen={isUploadOpen}
              onUploadClose={() => setIsUploadOpen(false)}
              onCountChange={setMaterialCount}
              onUploaded={(count, undo) =>
                setToast({ text: `자료 ${count}개를 올렸어요`, variant: 'success', action: { label: '되돌리기', onClick: undo } })
              }
              // MSG-040
              onDownloadError={() => showError('파일을 다운로드하지 못했어요. 잠시 후 다시 시도해 주세요.')}
            />
          </section>
        </aside>
      </div>

      {templateModal?.view === 'gallery' && (
        <TemplateGalleryModal
          templates={orderedTemplates}
          // 회의에 양식이 걸려 있으면 그 양식, 없으면 워크스페이스 기본 양식을 고른 채로 연다 (REQ-199, SCRUM-410)
          selectedId={meeting.templateId ?? workspaceDefaultId}
          defaultTemplateId={workspaceDefaultId}
          workspaceName={workspaceName}
          onOpenDetail={(index) => setTemplateModal({ view: 'detail', index })}
          onToggleFavorite={(templateId) => void toggleFavorite(templateId)}
          onCreateTemplate={() => navigate('/templates/new')}
          onUse={
            canChooseTemplate
              ? (templateId) => {
                  void chooseTemplate(templateId);
                  setTemplateModal(null);
                }
              : undefined
          }
          onClose={() => setTemplateModal(null)}
        />
      )}
      {templateModal?.view === 'detail' && (
        <TemplateDetailModal
          templates={orderedTemplates}
          index={templateModal.index}
          onUse={
            canChooseTemplate
              ? (templateId) => {
                  void chooseTemplate(templateId);
                  setTemplateModal(null);
                }
              : undefined
          }
          onClose={() => setTemplateModal(null)}
          onBack={() => setTemplateModal({ view: 'gallery' })}
        />
      )}
      {isConsentOpen && <ConsentModal onCancel={() => setIsConsentOpen(false)} onAgree={start} />}
      {isStarting && <StartingModal />}
      {micDialog && (
        <MicPermissionDialog
          state={micDialog}
          isChecking={isCheckingMic}
          onAllow={() => void requestMicAndStart()}
          onClose={() => setMicDialog(null)}
        />
      )}
      {isCancelDialogOpen && (
        // MSG-082 회의 삭제 확인 (2026-11-17): 삭제 목록으로 가서 3개월 동안 복구할 수 있다
        <ConfirmDialog
          title={`'${meeting.title}'${objectParticle(meeting.title)} 삭제할까요?`}
          message={'참석자에게 회의 취소 알림이 가요.\n삭제한 회의는 3개월 동안 삭제 목록에서 복구할 수 있어요.'}
          cancelLabel="취소"
          confirmLabel="삭제하기"
          isDanger
          onCancel={() => setIsCancelDialogOpen(false)}
          onConfirm={cancel}
        />
      )}
      {/* 회의 정보 수정 창 (하위 라우트 edit) */}
      <Outlet />
    </AppLayout>
  );
}
