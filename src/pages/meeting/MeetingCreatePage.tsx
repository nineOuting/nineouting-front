import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Navigate, useBlocker, useLocation, useNavigate, useParams } from 'react-router-dom';
import { errorMessage, isApiError } from '../../api/client';
import { chooseMeetingTemplate, createMeeting, updateMeeting } from '../../api/meeting';
import { listMinutesTemplates } from '../../api/minutes';
import { getMe } from '../../api/user';
import { getFolder, getWorkspace, listFolderMemberDetails, listFolderMembers, listFolders } from '../../api/workspace';
import Button from '../../components/Button';
import ConfirmDialog from '../../components/ConfirmDialog';
import DatePicker from '../../components/DatePicker';
import DropdownMenu from '../../components/DropdownMenu';
import Modal from '../../components/Modal';
import chevronDownIcon from '../../assets/icons/chevron-down.svg';
import clockIcon from '../../assets/icons/clock.svg';
import folderIcon from '../../assets/icons/folder-sm.svg';
import historyIcon from '../../assets/icons/history.svg';
import personIcon from '../../assets/icons/person.svg';
import pinIcon from '../../assets/icons/pin.svg';
import Icon from '../../components/Icon';
import TextField from '../../components/TextField';
import Skeleton from '../../components/Skeleton';
import Toast, { type ToastMessage } from '../../components/Toast';
import type { Agenda, Meeting, MeetingBasicInfo, Member } from '../../types/meeting';
import LoadPreviousSettings, { type PreviousSettings } from './LoadPreviousSettings';
import MemberPickerMenu from './MemberPickerMenu';
import { toIsoDate } from '../../utils/calendar';
import { backToOf } from '../../utils/meetingFormat';
import styles from './MeetingCreatePage.module.css';

// 폴더 목록을 받는 동안 프로젝트 폴더 칸 안의 회색 자리
const FOLDER_NAME_SKELETON_WIDTH = 200;
const FOLDER_NAME_SKELETON_HEIGHT = 20;
const ICON_SIZE = 20;
const SMALL_ICON_SIZE = 16;
const TITLE_MAX_LENGTH = 100;
const LOCATION_MAX_LENGTH = 100;
const SLOT_MINUTES = 30;
const MINUTES_PER_DAY = 24 * 60;

/** 디자인 CreateMeetingModal 회의 길이 칩. custom이면 종료 시간을 직접 고른다 */
type Duration = 30 | 60 | 90 | 'custom';
const DURATION_OPTIONS: { value: Duration; label: string }[] = [
  { value: 30, label: '30분' },
  { value: 60, label: '1시간' },
  { value: 90, label: '1시간 30분' },
  { value: 'custom', label: '직접 입력' },
];
/** 직접 입력의 종료 시간 후보: 시작 시간에서 얼마나 뒤인지 */
const END_OFFSETS = [30, 60, 90, 120, 180];
const DEFAULT_DURATION = 60 satisfies Duration;

/** 기본 정보와, 새 회의일 때 함께 정하는 안건·회의록 작성자 (REQ-065~070) */
interface MeetingForm extends MeetingBasicInfo {
  agendas: Agenda[];
  writer?: Member;
}

const EMPTY_FORM: MeetingForm = {
  title: '',
  date: '',
  startTime: '',
  endTime: '',
  location: '',
  attendees: [],
  agendas: [],
};

type FieldErrors = Partial<Record<'title' | 'date' | 'startTime' | 'endTime' | 'writer', string>>;
type OpenMenu = 'writer' | 'startTime' | 'endTime' | 'folder';

function pickBasicInfo({ title, date, startTime, endTime, location, attendees }: MeetingBasicInfo): MeetingBasicInfo {
  return { title, date, startTime, endTime, location, attendees };
}

function toMinutes(time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
}

function toTime(minutes: number) {
  const clamped = Math.min(Math.max(minutes, 0), MINUTES_PER_DAY - 1);
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

function durationLabel(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours}시간` : '', rest ? `${rest}분` : ''].filter(Boolean).join(' ');
}

/** 시작 시간 후보: 30분 단위 */
const START_SLOTS = Array.from({ length: MINUTES_PER_DAY / SLOT_MINUTES }, (_, index) => toTime(index * SLOT_MINUTES));

/** 정보 수정으로 열 때 저장된 길이가 칩 중 하나면 그 칩을, 아니면 직접 입력을 고른다 */
function durationOf(form: MeetingBasicInfo): Duration {
  if (!form.startTime || !form.endTime) {
    return DEFAULT_DURATION;
  }
  const minutes = toMinutes(form.endTime) - toMinutes(form.startTime);
  return minutes === 30 || minutes === 60 || minutes === 90 ? minutes : 'custom';
}

/** REQ-071 필수 항목이 비어 있으면 칸 아래에 안내한다. 문구는 meeting-service 검증 메시지와 같게 맞췄다 */
/** 지금 시각 (14:05) */
function nowTime() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function validate(form: MeetingForm, todayIso: string, initial: MeetingForm): FieldErrors {
  const errors: FieldErrors = {};
  const isUnchangedSchedule = form.date === initial.date && form.startTime === initial.startTime;
  if (!form.title.trim()) {
    errors.title = '회의명을 입력해 주세요';
  }
  if (!form.date) {
    errors.date = '날짜를 선택해 주세요';
  } else if (form.date < todayIso && form.date !== initial.date) {
    // 지난 날은 고를 수 없다. 이미 날짜가 지난 예정 회의를 고칠 때 날짜를 그대로 두는 것은 받는다 (SCRUM-410)
    errors.date = '지난 날짜는 선택할 수 없어요';
  }
  if (!form.startTime) {
    errors.startTime = '시작 시간을 선택해 주세요';
  } else if (form.date === todayIso && form.startTime <= nowTime() && !isUnchangedSchedule) {
    // 오늘이면 지난 시간은 고를 수 없다. 이미 시작 시간이 지난 오늘 회의를 고칠 때 그대로 두는 것은 받는다 (SCRUM-410)
    errors.startTime = '지난 시간은 선택할 수 없어요';
  } else if (!form.endTime) {
    errors.endTime = '종료 예정 시간을 선택해 주세요';
  } else if (form.endTime <= form.startTime) {
    errors.endTime = '종료 시간은 시작 시간보다 늦게 설정해 주세요.';
  }
  return errors;
}

/**
 * REQ-059~072 회의 생성(프로젝트 폴더 화면 위 창)·정보 수정(회의 대기 화면 위 창). 디자인 Version02 CreateMeetingModal.
 * QA 145 참석자를 따로 고르지 않는다 (폴더 멤버 모두). 회의록 작성자는 만든 사람이 기본이고 폴더 멤버 중에서 바꾼다
 */
export default function MeetingCreatePage() {
  const navigate = useNavigate();
  const params = useParams();
  const titleId = useId();
  const locationState = useLocation().state as { meeting?: Meeting } | null;
  const editingMeeting = locationState?.meeting;
  // 수정 창을 닫으면 회의 대기 화면이 원래 돌아갈 곳(홈, 아카이브 등)을 이어서 쓰게 넘긴다
  const backTo = backToOf(locationState);
  const isEdit = Boolean(params.meetingId);
  const routeFolderId = editingMeeting?.folderId ?? Number(params.folderId);
  // REQ-169 회의를 저장할 프로젝트 폴더. 폴더 화면의 [새 회의]로 들어오면 그 폴더가 골라져 있다 (수정할 때는 바꾸지 않는다)
  const [selectedFolderId, setSelectedFolderId] = useState(routeFolderId);
  const [folderOptions, setFolderOptions] = useState<{ folderId: number; name: string }[]>([]);
  // 폴더 목록을 받는 동안에도 프로젝트 폴더 칸 자리를 잡아 둔다 (받은 뒤에 끼어들면 아래 칸이 112px 밀렸다)
  const [isFolderLoading, setIsFolderLoading] = useState(() => Number.isInteger(routeFolderId));
  const [workspaceName, setWorkspaceName] = useState('');
  const folderId = isEdit ? routeFolderId : selectedFolderId;
  const [initialForm] = useState<MeetingForm>(() =>
    editingMeeting ? { ...pickBasicInfo(editingMeeting), agendas: [] } : EMPTY_FORM,
  );
  const [form, setForm] = useState<MeetingForm>(initialForm);
  const [todayIso] = useState(() => toIsoDate(new Date()));
  const [duration, setDuration] = useState<Duration>(() => durationOf(initialForm));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [folderMembers, setFolderMembers] = useState<Member[]>([]);
  const [me, setMe] = useState<Member>();
  // 작성자 고르기 목록에 이메일을 함께 보여 준다 (없어도 이름으로 고를 수 있다)
  const [emails, setEmails] = useState<Record<number, string>>({});
  const [openMenu, setOpenMenu] = useState<OpenMenu | null>(null);
  const [isLoadPreviousOpen, setIsLoadPreviousOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const closeMenu = useCallback(() => setOpenMenu(null), []);
  const writerAnchorRef = useRef<HTMLButtonElement>(null);
  const folderAnchorRef = useRef<HTMLButtonElement>(null);
  const startAnchorRef = useRef<HTMLButtonElement>(null);
  const endAnchorRef = useRef<HTMLButtonElement>(null);
  const isDirty = JSON.stringify(form) !== JSON.stringify(initialForm);
  const hasFolder = Number.isInteger(folderId);
  const closePath = isEdit ? `/meetings/${params.meetingId}` : `/folders/${routeFolderId}`;
  // REQ-072 입력한 내용이 있으면 취소, 사이드바 등 어느 쪽으로 나가든 먼저 묻는다. 저장하고 넘어갈 때는 묻지 않는다
  const leaveBlocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && !isSubmitting && currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!isDirty) {
      return undefined;
    }
    // REQ-072 새로고침·탭 닫기로 나갈 때도 브라우저 확인 창을 띄운다
    const handleBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // REQ-199 워크스페이스 회의록 기본 양식 (null이면 만들 때 서비스 기본 양식을 고른다)
  const [defaultTemplateId, setDefaultTemplateId] = useState<number | null>(null);

  // 수정 창에서도 폴더 칸을 보인다 (바꿀 수는 없다. 디자인 EditMeetingModal)
  useEffect(() => {
    if (!Number.isInteger(routeFolderId)) {
      return undefined;
    }
    let isCurrent = true;
    getFolder(routeFolderId)
      .then((folder) => Promise.all([listFolders(folder.workspaceId), getWorkspace(folder.workspaceId)]))
      .then(([folders, workspace]) => {
        if (isCurrent) {
          setFolderOptions(folders);
          setWorkspaceName(workspace.name);
          setDefaultTemplateId(workspace.defaultTemplateId);
          setIsFolderLoading(false);
        }
      })
      .catch(() => isCurrent && setIsFolderLoading(false));
    return () => {
      isCurrent = false;
    };
  }, [isEdit, routeFolderId]);

  useEffect(() => {
    if (!hasFolder) {
      return undefined;
    }
    let isCurrent = true;
    Promise.all([listFolderMembers(folderId), getMe()])
      .then(([members, loginUser]) => {
        if (isCurrent) {
          setFolderMembers(members);
          setMe(loginUser);
          // QA 160 폴더를 바꿨을 때 고른 작성자가 새 폴더 멤버가 아니면 만든 사람으로 되돌린다
          setForm((prev) =>
            prev.writer && !members.some(({ userId }) => userId === prev.writer?.userId) ? { ...prev, writer: undefined } : prev,
          );
        }
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setToast({ text: errorMessage(error), variant: 'error' });
        }
      });
    listFolderMemberDetails(folderId)
      .then((details) => isCurrent && setEmails(Object.fromEntries(details.map(({ userId, email }) => [userId, email]))))
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, [folderId, hasFolder, isEdit]);

  if (isEdit && !editingMeeting) {
    return <Navigate to={`/meetings/${params.meetingId}`} replace />;
  }
  if (!hasFolder) {
    return <Navigate to="/home" replace />;
  }

  const update = (patch: Partial<MeetingForm>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch)) {
        delete next[key as keyof FieldErrors];
      }
      if ('startTime' in patch) {
        delete next.endTime;
      }
      return next;
    });
  };

  /** 칩으로 길이를 고르면 시작 시간에 더해 종료 시간을 정한다 */
  const endFor = (startTime: string, nextDuration: Duration, currentEnd: string) => {
    if (!startTime) {
      return currentEnd;
    }
    return nextDuration === 'custom' ? currentEnd : toTime(toMinutes(startTime) + nextDuration);
  };

  const selectStartTime = (startTime: string) => {
    // 종료 시간을 직접 골랐으면 그 회의 길이를 그대로 두고 종료 시간을 함께 옮긴다 (디자인 체크 2026-11-19)
    const length = form.startTime && form.endTime ? toMinutes(form.endTime) - toMinutes(form.startTime) : 0;
    const keepsLength = duration === 'custom' && length > 0 && toMinutes(startTime) + length < MINUTES_PER_DAY;
    update({ startTime, endTime: keepsLength ? toTime(toMinutes(startTime) + length) : endFor(startTime, duration, form.endTime) });
    closeMenu();
  };

  const selectDuration = (nextDuration: Duration) => {
    setDuration(nextDuration);
    const fallbackEnd = form.startTime ? toTime(toMinutes(form.startTime) + DEFAULT_DURATION) : '';
    update({ endTime: endFor(form.startTime, nextDuration, form.endTime || fallbackEnd) });
  };

  // QA 145, 160 작성자 기본값은 만든 사람. 만든 사람도 이 폴더 멤버가 아니면 직접 골라야 한다
  const isMeFolderMember = folderMembers.some(({ userId }) => userId === me?.userId);
  const writer = form.writer ?? (isMeFolderMember ? me : undefined);

  const applyPreviousSettings = (settings: PreviousSettings) => {
    update(settings);
    setIsLoadPreviousOpen(false);
  };

  const handleClose = () => navigate(closePath, backTo ? { state: { backTo } } : undefined);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = validate(form, todayIso, initialForm);
    if (!isEdit && !writer) {
      nextErrors.writer = '회의록 작성자를 선택해 주세요';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || isSubmitting) {
      return;
    }
    const basicInfo = pickBasicInfo({ ...form, title: form.title.trim(), location: form.location.trim() });
    setIsSubmitting(true);
    try {
      const saved = editingMeeting
        ? await updateMeeting({ ...editingMeeting, ...basicInfo })
        : await createMeeting(folderId, {
            ...basicInfo,
            // 디자인 Version02: 안건은 대기 화면에서 정한다 (시작할 때 1개 이상 있어야 한다)
            agendas: form.agendas,
            writer,
            materials: [],
          });
      // REQ-199 워크스페이스 회의록 기본 양식을 먼저 골라 둔다 (대기 화면에서 바꿀 수 있다). 실패해도 회의는 만들어졌다.
      // 워크스페이스에 정한 양식이 없으면 서비스 기본 양식 (대기 화면의 기본 양식과 같은 기준, SCRUM-410)
      // 이름도 같이 보내 다른 참석자 대기 화면에 보이게 한다. 목록을 못 받으면 이름 없이 고른다 (SCRUM-419)
      if (!editingMeeting) {
        const templates = await listMinutesTemplates().catch(() => []);
        const templateId = defaultTemplateId ?? templates.find(({ isDefault }) => isDefault)?.templateId ?? null;
        if (templateId !== null) {
          const templateName = templates.find((template) => template.templateId === templateId)?.name;
          await chooseMeetingTemplate(saved.meetingId, templateId, templateName).catch(() => undefined);
        }
      }
      navigate(`/meetings/${saved.meetingId}`, { replace: true });
    } catch (error) {
      setIsSubmitting(false);
      // MSG-020 서버 오류, 네트워크 오류일 때만 정해 둔 문구를 쓴다. 권한 등 4xx는 서버 문구를 보여 준다
      const text = isApiError(error) && error.status < 500 ? errorMessage(error) : '회의를 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
      setToast({ text, variant: 'error' });
    }
  };

  const startMinutes = form.startTime ? toMinutes(form.startTime) : undefined;
  const endItems =
    startMinutes === undefined
      ? []
      : END_OFFSETS.filter((offset) => startMinutes + offset < MINUTES_PER_DAY).map((offset) => {
          const time = toTime(startMinutes + offset);
          return { id: time, label: `${time} (${durationLabel(offset)})`, isSelected: time === form.endTime };
        });

  return (
    <>
      {toast && <Toast message={toast} onClose={closeToast} />}
      {!isLoadPreviousOpen && (
        <Modal labelledBy={titleId} onClose={leaveBlocker.state === 'blocked' ? undefined : handleClose} className={styles.modal}>
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <div className={styles.scroll}>
              <div className={styles.titleGroup}>
                <h1 id={titleId} className={styles.title}>
                  {isEdit ? '회의 정보 수정' : '새 회의 만들기'}
                </h1>
                <p className={styles.subtitle}>
                  {isEdit
                    ? '바꾸면 폴더 멤버에게 알림이 가요. 회의를 시작하기 전까지만 바꿀 수 있어요'
                    : '기본 정보만 입력하면 돼요. 안건과 자료는 다음 화면에서 준비해요'}
                </p>
              </div>

              {!isEdit && (
                // QA 147 튜토리얼 3단계: [이전 회의 설정 불러오기]부터 시작 시간 줄까지 한 테두리로 가리킨다
                <button
                  type="button"
                  className={styles.loadPrevious}
                  data-tutorial="meeting-create-basic"
                  onClick={() => setIsLoadPreviousOpen(true)}
                >
                  <Icon src={historyIcon} size={SMALL_ICON_SIZE} />
                  이전 회의 설정 불러오기
                </button>
              )}

              <div className={styles.fields}>
                {(isFolderLoading || folderOptions.length > 0) && (
                  <div className={`${styles.field} ${styles.menuAnchor}`}>
                    <span className={styles.label}>프로젝트 폴더</span>
                    <button
                      ref={folderAnchorRef}
                      type="button"
                      className={[styles.box, openMenu === 'folder' ? styles.boxOpen : ''].filter(Boolean).join(' ')}
                      aria-label="프로젝트 폴더 선택"
                      aria-haspopup="listbox"
                      aria-expanded={openMenu === 'folder'}
                      disabled={isEdit || isFolderLoading}
                      onClick={() => setOpenMenu((menu) => (menu === 'folder' ? null : 'folder'))}
                    >
                      <Icon src={folderIcon} size={ICON_SIZE} className={styles.leadingIcon} />
                      {isFolderLoading ? (
                        <Skeleton width={FOLDER_NAME_SKELETON_WIDTH} height={FOLDER_NAME_SKELETON_HEIGHT} />
                      ) : (
                        <span className={styles.value}>
                          {[workspaceName, folderOptions.find(({ folderId: id }) => id === folderId)?.name]
                            .filter(Boolean)
                            .join(' / ')}
                        </span>
                      )}
                      {!isEdit && <Icon src={chevronDownIcon} size={ICON_SIZE} className={styles.trailingIcon} />}
                    </button>
                    {openMenu === 'folder' && (
                      <DropdownMenu
                        label="프로젝트 폴더"
                        emptyText="폴더가 없어요"
                        anchorRef={folderAnchorRef}
                        className={styles.folderMenu}
                        items={folderOptions.map((folder) => ({
                          id: String(folder.folderId),
                          label: workspaceName ? `${workspaceName} / ${folder.name}` : folder.name,
                          isSelected: folder.folderId === selectedFolderId,
                        }))}
                        onSelect={(id) => {
                          // 작성자는 새 폴더 멤버를 받은 뒤 다시 맞춘다 (QA 160)
                          setSelectedFolderId(Number(id));
                          closeMenu();
                        }}
                        onClose={closeMenu}
                      />
                    )}
                    {/* 피그마 프론트 "회의 정보 수정 창": 폴더 칸은 흐리게, 아래에 "폴더는 바꿀 수 없어요" */}
                    <span className={styles.helper}>
                      {isEdit ? '폴더는 바꿀 수 없어요' : '이 폴더 멤버의 캘린더에 회의가 바로 보여요'}
                    </span>
                  </div>
                )}

                {/* QA 142 필수 칸 표시: 회의명·회의 날짜·시작 시간(·직접 입력의 종료 시간)에 빨간 * */}
                <TextField
                  label="회의명"
                  required
                  placeholder="예: 서비스 개선 방향 논의"
                  maxLength={TITLE_MAX_LENGTH}
                  value={form.title}
                  error={errors.title}
                  onChange={(event) => update({ title: event.target.value })}
                />

                <div className={styles.row} data-tutorial="meeting-create-basic">
                  <div className={styles.field}>
                    <span className={styles.label}>
                      회의 날짜
                      <span className={styles.required}>*</span>
                    </span>
                    <DatePicker
                      // 지난 날은 고를 수 없다 (SCRUM-410)
                      minDate={todayIso}
                      label="회의 날짜 선택"
                      value={form.date}
                      error={Boolean(errors.date)}
                      onChange={(date) => update({ date })}
                    />
                    {errors.date && <p className={styles.error}>{errors.date}</p>}
                  </div>
                  <div className={`${styles.field} ${styles.menuAnchor}`}>
                    <span className={styles.label}>
                      시작 시간
                      <span className={styles.required}>*</span>
                    </span>
                    <button
                      ref={startAnchorRef}
                      type="button"
                      className={[
                        styles.box,
                        openMenu === 'startTime' ? styles.boxOpen : '',
                        errors.startTime ? styles.boxError : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      aria-label="시작 시간 선택"
                      aria-haspopup="listbox"
                      aria-expanded={openMenu === 'startTime'}
                      onClick={() => setOpenMenu((menu) => (menu === 'startTime' ? null : 'startTime'))}
                    >
                      <Icon src={clockIcon} size={ICON_SIZE} className={styles.leadingIcon} />
                      <span className={form.startTime ? styles.value : styles.placeholderText}>
                        {form.startTime || '시간 선택'}
                      </span>
                      <Icon src={chevronDownIcon} size={ICON_SIZE} className={styles.trailingIcon} />
                    </button>
                    {openMenu === 'startTime' && (
                      <DropdownMenu
                        label="시작 시간"
                        emptyText="고를 수 있는 시간이 없어요"
                        anchorRef={startAnchorRef}
                        className={styles.timeMenu}
                        // 오늘이면 지금보다 뒤의 시간만 (SCRUM-410)
                        items={START_SLOTS.filter((time) => form.date !== todayIso || time > nowTime()).map((time) => ({
                          id: time,
                          label: time,
                          isSelected: time === form.startTime,
                        }))}
                        onSelect={selectStartTime}
                        onClose={closeMenu}
                      />
                    )}
                    {errors.startTime && <p className={styles.error}>{errors.startTime}</p>}
                  </div>
                </div>

                <div className={styles.durationField}>
                  <span className={styles.durationLabel} id={`${titleId}-duration`}>
                    회의 길이
                  </span>
                  <div className={styles.chips} role="radiogroup" aria-labelledby={`${titleId}-duration`}>
                    {DURATION_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={duration === option.value}
                        className={[styles.chip, duration === option.value ? styles.chipSelected : ''].filter(Boolean).join(' ')}
                        onClick={() => selectDuration(option.value)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>

                {duration === 'custom' && (
                  <div className={`${styles.field} ${styles.menuAnchor}`}>
                    <span className={styles.label}>
                      종료 시간
                      <span className={styles.required}>*</span>
                    </span>
                    <button
                      ref={endAnchorRef}
                      type="button"
                      className={[
                        styles.box,
                        openMenu === 'endTime' ? styles.boxOpen : '',
                        errors.endTime ? styles.boxError : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      aria-label="종료 시간 선택"
                      aria-haspopup="listbox"
                      aria-expanded={openMenu === 'endTime'}
                      onClick={() => setOpenMenu((menu) => (menu === 'endTime' ? null : 'endTime'))}
                    >
                      <Icon src={clockIcon} size={ICON_SIZE} className={styles.leadingIcon} />
                      <span className={form.endTime ? styles.value : styles.placeholderText}>
                        {form.endTime || '시간 선택'}
                      </span>
                      <Icon src={chevronDownIcon} size={ICON_SIZE} className={styles.trailingIcon} />
                    </button>
                    {openMenu === 'endTime' && (
                      <DropdownMenu
                        label="종료 시간"
                        emptyText="시작 시간을 먼저 골라 주세요"
                        anchorRef={endAnchorRef}
                        className={styles.endMenu}
                        items={endItems}
                        onSelect={(time) => {
                          update({ endTime: time });
                          closeMenu();
                        }}
                        onClose={closeMenu}
                      />
                    )}
                    {errors.endTime && <p className={styles.error}>{errors.endTime}</p>}
                  </div>
                )}
                {duration !== 'custom' && errors.endTime && <p className={styles.error}>{errors.endTime}</p>}

                {/* QA 145 회의록 작성자: 만든 사람이 기본, 폴더 멤버 중에서 바꾼다. 수정 창에는 없다 (대기 화면에서 바꾼다) */}
                {!isEdit && (
                  <div className={`${styles.field} ${styles.menuAnchor}`}>
                    <span className={styles.label}>회의록 작성자</span>
                    <button
                      ref={writerAnchorRef}
                      type="button"
                      className={[styles.box, openMenu === 'writer' ? styles.boxOpen : '', errors.writer ? styles.boxError : '']
                        .filter(Boolean)
                        .join(' ')}
                      aria-label="회의록 작성자 선택"
                      aria-haspopup="listbox"
                      aria-expanded={openMenu === 'writer'}
                      onClick={() => setOpenMenu((menu) => (menu === 'writer' ? null : 'writer'))}
                    >
                      <Icon src={personIcon} size={ICON_SIZE} className={styles.leadingIcon} />
                      {writer ? (
                        <span className={styles.value}>
                          {writer.name}
                          {writer.userId === me?.userId ? ' (나)' : ''}
                        </span>
                      ) : (
                        <span className={styles.placeholderText}>작성자 선택</span>
                      )}
                      <Icon src={chevronDownIcon} size={ICON_SIZE} className={styles.trailingIcon} />
                    </button>
                    {openMenu === 'writer' && (
                      <MemberPickerMenu
                        title="폴더 멤버"
                        emptyText="폴더 멤버가 없어요"
                        anchorRef={writerAnchorRef}
                        className={styles.writerMenu}
                        members={folderMembers}
                        selectedIds={writer ? [writer.userId] : []}
                        emails={emails}
                        footnote="회의록 작성자는 폴더 멤버 중 한 명이에요"
                        onSelect={(member) => {
                          update({ writer: member });
                          closeMenu();
                        }}
                        onClose={closeMenu}
                      />
                    )}
                    {errors.writer ? (
                      <p className={styles.error}>{errors.writer}</p>
                    ) : (
                      <span className={styles.helper}>회의를 시작하고 회의록을 정리해요. 폴더 멤버 중에서 바꿀 수 있어요</span>
                    )}
                  </div>
                )}

                <TextField
                  label="장소 (선택)"
                  placeholder="회의 장소 입력"
                  maxLength={LOCATION_MAX_LENGTH}
                  value={form.location}
                  onChange={(event) => update({ location: event.target.value })}
                  leading={<Icon src={pinIcon} size={ICON_SIZE} className={styles.leadingIcon} />}
                />

              </div>
            </div>

            <div className={styles.actions}>
              <Button variant="secondary" size="md" onClick={handleClose}>
                취소
              </Button>
              {/* REQ-070 만드는 동안 버튼이 로딩 표시로 바뀌고 다시 누를 수 없다 */}
              <Button type="submit" size="md" isLoading={isSubmitting}>
                {isEdit ? '저장' : isSubmitting ? '만드는 중' : '회의 만들기'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {isLoadPreviousOpen && (
        <LoadPreviousSettings
          folderId={folderId}
          onBack={() => setIsLoadPreviousOpen(false)}
          onApply={applyPreviousSettings}
        />
      )}
      {leaveBlocker.state === 'blocked' && (
        <ConfirmDialog
          title="작성 중인 회의가 있어요"
          message="지금 나가면 입력한 내용이 모두 사라져요. 그래도 나갈까요?"
          cancelLabel="나가기"
          confirmLabel="계속 작성하기"
          onCancel={() => leaveBlocker.proceed()}
          onConfirm={() => leaveBlocker.reset()}
          onDismiss={() => leaveBlocker.reset()}
        />
      )}
    </>
  );
}
