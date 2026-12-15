import { useEffect, useState } from 'react';
import addIcon from '../../assets/icons/add-sm.svg';
import emptyCharacter from '../../assets/characters/empty.svg';
import archiveIcon from '../../assets/icons/archive.svg';
import closeIcon from '../../assets/icons/close-sm.svg';
import deleteIcon from '../../assets/icons/delete-sm.svg';
import dragIcon from '../../assets/icons/drag.svg';
import editIcon from '../../assets/icons/edit.svg';
import Button from '../../components/Button';
import ConfirmDialog from '../../components/ConfirmDialog';
import Icon from '../../components/Icon';
import { useSortableDrag } from '../../hooks/useSortableDrag';
import type { Agenda, PendingAgenda } from '../../types/meeting';
import styles from './AgendaBoard.module.css';

const EMPTY_CHARACTER_SIZE = 64;
const ICON_SIZE = 20;
const SMALL_ICON_SIZE = 16;
// 디자인 RemoveDecision: 16px 칸에 12px 아이콘
const REMOVE_ICON_SIZE = 12;
// meeting-service AgendaRequest 제한과 같다
const TITLE_MAX_LENGTH = 100;
const DECISION_MAX_LENGTH = 200;
const DECISION_MAX_COUNT = 5;

type DraftErrors = Record<string, { title?: string; decisions?: string }>;

interface AgendaBoardProps {
  agendas: Agenda[];
  /** 폴더의 남은 안건 (다른 회의가 불러간 것은 빼고 넘긴다) */
  pendingAgendas: PendingAgenda[];
  /** REQ-130, QA 153 시작 전에는 폴더 멤버 누구나 고친다 */
  canEdit: boolean;
  /** 회의 예정 길이(분). 머리말에 보여 준다 */
  durationMinutes?: number;
  /** 저장에 성공하면 true */
  onSave: (agendas: Agenda[]) => Promise<boolean>;
  /** 남은 안건을 이번 회의로 가져온 뒤 알림 (되돌리기 포함) */
  onCarryOver: (agenda: Agenda, undo: () => void) => void;
  /** 남은 안건 휴지통 (폴더의 남은 안건에서 버린다) */
  onDiscardPending: (pending: PendingAgenda) => void;
  /** 수정 모드에 들어가고 나올 때 (피그마 MeetingWaiting_EditAgenda: 수정 중에는 [회의 시작하기]를 막는다) */
  onEditingChange?: (isEditing: boolean) => void;
}

function totalDecisionPoints(agendas: Agenda[]) {
  return agendas.reduce((sum, agenda) => sum + agenda.decisionPoints.length, 0);
}

function fromPending(pending: PendingAgenda): Agenda {
  return {
    id: crypto.randomUUID(),
    title: pending.title,
    decisionPoints: pending.decisionPoints,
    pendingAgendaId: pending.id,
    carriedOverFrom: pending.carriedOverFrom,
  };
}

// 끌어서 순서 바꾸기 목록 이름 (안건 목록, 안건마다 결정할 사항 목록)
const AGENDA_GROUP = 'agendas';
const DECISION_GROUP_PREFIX = 'decisions:';

function move<T>(list: T[], from: number, to: number) {
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** 저장 전에 빈 칸을 정리하고 meeting-service 검증과 같은 규칙으로 확인한다 */
function cleanDraft(draft: Agenda[]) {
  const cleaned = draft
    .map((agenda) => ({
      ...agenda,
      title: agenda.title.trim(),
      decisionPoints: agenda.decisionPoints.map((point) => point.trim()).filter(Boolean),
    }))
    // 아무것도 쓰지 않은 새 안건 칸은 조용히 뺀다
    .filter((agenda) => agenda.title || agenda.decisionPoints.length > 0);
  const errors: DraftErrors = {};
  for (const agenda of cleaned) {
    if (!agenda.title) {
      errors[agenda.id] = { ...errors[agenda.id], title: '안건을 입력해 주세요' };
    }
    if (agenda.decisionPoints.length === 0) {
      errors[agenda.id] = { ...errors[agenda.id], decisions: '결정할 사항을 1개 이상 입력해 주세요' };
    }
  }
  return { cleaned, errors };
}

/**
 * 디자인 Version02 회의 대기 "논의할 안건" 카드. 평소에는 읽기 전용 목록이고 [안건 수정]을 누르면 그 자리에서 바로 고친다.
 * 아래 "이전 회의에서 남은 안건"은 체크하면 이번 회의 안건에 들어간다 (REQ-065~069, 170)
 */
export default function AgendaBoard({
  agendas,
  pendingAgendas,
  canEdit,
  durationMinutes,
  onSave,
  onCarryOver,
  onDiscardPending,
  onEditingChange,
}: AgendaBoardProps) {
  const [draft, setDraft] = useState<Agenda[] | null>(null);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);
  const [focusId, setFocusId] = useState<string>();
  const isEditing = draft !== null;
  useEffect(() => {
    onEditingChange?.(isEditing);
  }, [isEditing, onEditingChange]);
  const shown = draft ?? agendas;
  const isDirty = isEditing && JSON.stringify(draft) !== JSON.stringify(agendas);
  // 같은 남은 안건을 두 번 불러오지 않게 이미 들어간 것은 뺀다
  const availablePending = pendingAgendas.filter(
    ({ id }) => !shown.some((agenda) => agenda.pendingAgendaId === id),
  );

  const updateDraft = (updater: (prev: Agenda[]) => Agenda[]) => setDraft((prev) => (prev ? updater(prev) : prev));

  const updateAgenda = (agendaId: string, patch: Partial<Agenda>) => {
    updateDraft((prev) => prev.map((agenda) => (agenda.id === agendaId ? { ...agenda, ...patch } : agenda)));
    setErrors((prev) => {
      if (!prev[agendaId]) {
        return prev;
      }
      const next = { ...prev };
      delete next[agendaId];
      return next;
    });
  };

  const startEditing = () => {
    setErrors({});
    // 디자인 EditAgendaRow_03: 새 안건은 빈 결정할 사항 칸 없이 [결정할 사항 추가]만 보인다 (SCRUM-364)
    setDraft(agendas.length > 0 ? agendas : [{ id: crypto.randomUUID(), title: '', decisionPoints: [] }]);
  };

  const addAgenda = () => {
    const id = crypto.randomUUID();
    updateDraft((prev) => [...prev, { id, title: '', decisionPoints: [] }]);
    setFocusId(id);
  };

  const save = async () => {
    if (!draft) {
      return;
    }
    const { cleaned, errors: nextErrors } = cleanDraft(draft);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setIsSaving(true);
    const isSaved = await onSave(cleaned);
    setIsSaving(false);
    if (isSaved) {
      setDraft(null);
    }
  };

  const cancel = () => {
    if (isDirty) {
      setIsDiscardOpen(true);
    } else {
      setDraft(null);
    }
  };

  const carryOver = (pending: PendingAgenda) => {
    const agenda = fromPending(pending);
    if (isEditing) {
      updateDraft((prev) => [...prev, agenda]);
      return;
    }
    const before = agendas;
    void onSave([...agendas, agenda]).then((isSaved) => {
      if (isSaved) {
        onCarryOver(agenda, () => void onSave(before));
      }
    });
  };

  /**
   * 끌어서 순서 바꾸기 (양식 편집 미리보기와 같은 방식, SCRUM-410). 끄는 안건 카드 자체가 마우스를 따라오고
   * 다른 안건은 자리를 비켜 준다. 결정할 사항은 같은 안건 안에서만 옮긴다 (group = 안건 번호)
   */
  const sortable = useSortableDrag((group, from, to) => {
    if (group === AGENDA_GROUP) {
      updateDraft((prev) => move(prev, from, to));
      return;
    }
    const agendaId = group.slice(DECISION_GROUP_PREFIX.length);
    updateDraft((prev) =>
      prev.map((agenda) => (agenda.id === agendaId ? { ...agenda, decisionPoints: move(agenda.decisionPoints, from, to) } : agenda)),
    );
  });

  // QA 146 안건이 없어도 시작할 수 있다
  const subtitle = isEditing
    ? '안건 없이도 회의를 시작할 수 있어요. 안건을 추가할 때는 안건명을 입력해 주세요.'
    : agendas.length === 0
      ? '안건과 결정할 사항을 미리 적으면 AI가 회의 내용을 더 정확하게 정리할 수 있어요.'
      : [`결정할 사항 ${totalDecisionPoints(agendas)}개`, durationMinutes ? `전체 회의 ${durationMinutes}분` : '']
          .filter(Boolean)
          .join(' · ');

  return (
    // data-tutorial: QA 147 튜토리얼 3단계 회의 대기 안내가 가리킨다
    <section className={[styles.card, isEditing ? styles.editing : ''].filter(Boolean).join(' ')} data-tutorial="waiting-agenda">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <div className={styles.titleRow}>
            <h2 className={styles.title}>{isEditing ? '논의할 안건 수정' : '논의할 안건'}</h2>
            <span className={styles.countBadge}>{shown.length}개</span>
          </div>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
        {isEditing ? (
          <div className={styles.headerActions}>
            <Button variant="secondary" size="md" className={styles.smallButton} onClick={cancel}>
              취소
            </Button>
            <Button size="md" className={styles.smallButton} isLoading={isSaving} onClick={() => void save()}>
              저장
            </Button>
          </div>
        ) : (
          canEdit && (
            // QA 146 안건이 0개면 [안건 추가], 1개 이상이면 [안건 수정]
            <Button variant="secondary" size="md" className={styles.smallButton} onClick={startEditing}>
              <Icon src={agendas.length === 0 ? addIcon : editIcon} size={SMALL_ICON_SIZE} />
              {agendas.length === 0 ? '안건 추가' : '안건 수정'}
            </Button>
          )
        )}
      </div>

      {!isEditing && agendas.length === 0 && (
        <div className={styles.empty}>
          {/* 디자인 체크 2026-11-19: 느낌표 대신 넵넵 캐릭터 */}
          {/* 캐릭터는 모양만 쓰고 테마의 보라로 칠한다 (SCRUM-365) */}
          <Icon src={emptyCharacter} size={EMPTY_CHARACTER_SIZE} className={styles.emptyIcon} />
          <p className={styles.emptyTitle}>아직 안건이 없어요</p>
          <p className={styles.emptyText}>
            {canEdit ? '안건 없이도 바로 회의를 시작할 수 있어요.' : '폴더 멤버가 안건을 추가하면 여기에 보여요'}
          </p>
        </div>
      )}

      {!isEditing && agendas.length > 0 && (
        <ol className={styles.viewList}>
          {agendas.map((agenda) => (
            <li key={agenda.id} className={styles.viewItem}>
              <div className={styles.viewTitleRow}>
                <h3 className={styles.viewTitle}>{agenda.title}</h3>
                {agenda.carriedOverFrom && (
                  <span className={styles.carriedChip}>
                    <Icon src={archiveIcon} size={SMALL_ICON_SIZE} />
                    지난 회의에서 넘어옴 · {agenda.carriedOverFrom}
                  </span>
                )}
              </div>
              <div className={styles.decisionBlock}>
                <p className={styles.decisionLabel}>결정할 사항</p>
                {agenda.decisionPoints.length === 0 ? (
                  <p className={styles.noDecision}>아직 결정할 사항이 없어요</p>
                ) : (
                  <ul className={styles.decisionList}>
                    {agenda.decisionPoints.map((point, index) => (
                      <li key={index} className={styles.decisionItem}>
                        <span className={styles.pendingDot} aria-hidden="true" />
                        {point}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      {isEditing && draft && (
        <>
          <ol className={styles.editList}>
            {draft.map((agenda, agendaIndex) => {
              const agendaErrors = errors[agenda.id];
              const decisionGroup = `${DECISION_GROUP_PREFIX}${agenda.id}`;
              const agendaOffset = sortable.offsetOf(AGENDA_GROUP, agendaIndex);
              return (
                <li
                  key={agenda.id}
                  ref={sortable.register(AGENDA_GROUP, agendaIndex)}
                  className={[
                    styles.editItem,
                    sortable.isDragging(AGENDA_GROUP, agendaIndex) ? styles.dragging : '',
                    sortable.isMakingRoom(AGENDA_GROUP, agendaIndex) ? styles.makingRoom : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={agendaOffset ? { transform: `translateY(${agendaOffset}px)` } : undefined}
                >
                  <span
                    className={styles.handle}
                    role="button"
                    tabIndex={0}
                    aria-label="끌어서 안건 순서 바꾸기 (위아래 방향키로도 옮겨요)"
                    {...sortable.handleProps(AGENDA_GROUP, agendaIndex)}
                  >
                    <Icon src={dragIcon} size={ICON_SIZE} />
                  </span>
                  <div className={styles.editBody}>
                    <div className={styles.editTitleRow}>
                      <input
                        className={[styles.titleInput, agendaErrors?.title ? styles.inputError : ''].filter(Boolean).join(' ')}
                        value={agenda.title}
                        maxLength={TITLE_MAX_LENGTH}
                        placeholder="안건 제목을 입력하세요"
                        aria-label="안건 제목"
                        aria-invalid={Boolean(agendaErrors?.title)}
                        // 새로 추가한 칸에 바로 쓸 수 있게
                        ref={(element) => {
                          if (element && focusId === agenda.id) {
                            element.focus();
                            setFocusId(undefined);
                          }
                        }}
                        onChange={(event) => updateAgenda(agenda.id, { title: event.target.value })}
                      />
                      <button
                        type="button"
                        className={styles.iconButton}
                        aria-label={`${agenda.title || '새 안건'} 삭제`}
                        onClick={() => updateDraft((prev) => prev.filter(({ id }) => id !== agenda.id))}
                      >
                        <Icon src={deleteIcon} size={SMALL_ICON_SIZE} />
                      </button>
                    </div>
                    {agendaErrors?.title && <p className={styles.fieldError}>{agendaErrors.title}</p>}
                    {agenda.carriedOverFrom && (
                      <p className={styles.carriedNote}>
                        <Icon src={archiveIcon} size={SMALL_ICON_SIZE - 4} />
                        지난 회의에서 넘어옴 · {agenda.carriedOverFrom}
                      </p>
                    )}
                    <div className={styles.decisionEdit}>
                      <p className={styles.decisionLabel}>결정할 사항</p>
                      {agenda.decisionPoints.map((point, index) => (
                        <div
                          key={index}
                          ref={sortable.register(decisionGroup, index)}
                          className={[
                            styles.decisionRow,
                            sortable.isDragging(decisionGroup, index) ? styles.decisionDragging : '',
                            sortable.isMakingRoom(decisionGroup, index) ? styles.makingRoom : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          style={
                            sortable.offsetOf(decisionGroup, index)
                              ? { transform: `translateY(${sortable.offsetOf(decisionGroup, index)}px)` }
                              : undefined
                          }
                        >
                          <span
                            className={styles.smallHandle}
                            role="button"
                            tabIndex={0}
                            aria-label="끌어서 결정할 사항 순서 바꾸기 (위아래 방향키로도 옮겨요)"
                            {...sortable.handleProps(decisionGroup, index)}
                          >
                            <Icon src={dragIcon} size={SMALL_ICON_SIZE} />
                          </span>
                          <input
                            className={styles.decisionInput}
                            value={point}
                            maxLength={DECISION_MAX_LENGTH}
                            placeholder="결정할 사항을 입력하세요"
                            aria-label={`결정할 사항 ${index + 1}`}
                            onChange={(event) =>
                              updateAgenda(agenda.id, {
                                decisionPoints: agenda.decisionPoints.map((value, pointIndex) =>
                                  pointIndex === index ? event.target.value : value,
                                ),
                              })
                            }
                          />
                          <button
                            type="button"
                            className={styles.removeDecision}
                            aria-label={`결정할 사항 ${index + 1} 지우기`}
                            onClick={() =>
                              updateAgenda(agenda.id, {
                                decisionPoints: agenda.decisionPoints.filter((_, pointIndex) => pointIndex !== index),
                              })
                            }
                          >
                            <Icon src={closeIcon} size={REMOVE_ICON_SIZE} />
                          </button>
                        </div>
                      ))}
                      {agendaErrors?.decisions && <p className={styles.fieldError}>{agendaErrors.decisions}</p>}
                      {/* MSG-088 5개가 되면 버튼을 흐리게 하고, 마우스를 올리면 말풍선으로 알린다 (디자인 06 상태 모음) */}
                      <span className={styles.addDecisionWrap}>
                        <button
                          type="button"
                          className={styles.addDecision}
                          disabled={agenda.decisionPoints.length >= DECISION_MAX_COUNT}
                          onClick={() => updateAgenda(agenda.id, { decisionPoints: [...agenda.decisionPoints, ''] })}
                        >
                          <Icon src={addIcon} size={SMALL_ICON_SIZE} />
                          결정할 사항 추가
                        </button>
                        {agenda.decisionPoints.length >= DECISION_MAX_COUNT && (
                          <span className={styles.limitTooltip} role="tooltip">
                            결정할 사항은 안건마다 5개까지 넣을 수 있어요.
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          <button type="button" className={styles.addAgenda} onClick={addAgenda}>
            <Icon src={addIcon} size={ICON_SIZE} />
            안건 추가
          </button>
        </>
      )}

      {canEdit && availablePending.length > 0 && (
        <div className={styles.pending}>
          <div className={styles.pendingHead}>
            <h3 className={styles.pendingTitle}>
              이전 회의에서 남은 안건 <span className={styles.pendingCount}>{availablePending.length}개</span>
            </h3>
            <p className={styles.pendingHint}>체크하면 이번 회의 안건에 추가돼요</p>
          </div>
          <ul className={styles.pendingList}>
            {availablePending.map((pending) => (
              <li key={pending.id}>
                <label className={styles.pendingItem}>
                  <input type="checkbox" className={styles.pendingCheck} checked={false} onChange={() => carryOver(pending)} />
                  <span className={styles.pendingTexts}>
                    <span className={styles.pendingName}>{pending.title}</span>
                    <span className={styles.pendingMeta}>지난 회의 · {pending.carriedOverFrom}</span>
                  </span>
                </label>
                <button
                  type="button"
                  className={`${styles.iconButton} ${styles.pendingDelete}`}
                  aria-label={`${pending.title} 남은 안건에서 지우기`}
                  onClick={() => onDiscardPending(pending)}
                >
                  <Icon src={deleteIcon} size={SMALL_ICON_SIZE} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {isDiscardOpen && (
        <ConfirmDialog
          title="수정한 내용을 저장하지 않을까요?"
          message="나가면 고친 안건과 결정할 사항이 사라져요"
          cancelLabel="계속 수정하기"
          confirmLabel="저장하지 않고 나가기"
          onCancel={() => setIsDiscardOpen(false)}
          onConfirm={() => {
            setIsDiscardOpen(false);
            setDraft(null);
            setErrors({});
          }}
        />
      )}
    </section>
  );
}
