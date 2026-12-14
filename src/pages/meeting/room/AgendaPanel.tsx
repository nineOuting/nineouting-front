import { useCallback, useEffect, useRef, useState } from "react";
import type { DecisionStatusEdit } from "../../../api/meeting";
import markerCurrent from "../../../assets/icons/agenda-marker-current.svg";
import markerDone from "../../../assets/icons/agenda-marker-done.svg";
import markerNext from "../../../assets/icons/agenda-marker-next.svg";
import addIcon from "../../../assets/icons/add-sm.svg";
import aiIcon from "../../../assets/icons/ai-summary.svg";
import checkIcon from "../../../assets/icons/check.svg";
import chevronIcon from "../../../assets/icons/chevron-right-line.svg";
import deleteIcon from "../../../assets/icons/delete-sm.svg";
import editIcon from "../../../assets/icons/edit.svg";
import evidenceIcon from "../../../assets/icons/evidence.svg";
import moreIcon from "../../../assets/icons/more-vert.svg";
import pauseIcon from "../../../assets/icons/pause.svg";
import Icon from "../../../components/Icon";
import type { DecisionPoint, RoomAgenda } from "../../../types/meetingRoom";
import ActionMenu from "../../workspace/ActionMenu";
import styles from "./AgendaPanel.module.css";

const ICON_SIZE = 16;
const DECISION_MAX_COUNT = 5;
const MENU_GAP = 8;
const DECISION_MAX_LENGTH = 200;
// MSG-030
const EMPTY_SUMMARY_MESSAGE = "결정 내용을 입력해 주세요.";
// 사용자가 결정으로 정했는데 내용이 없을 때 ai-service가 넣는 고정 문구 (agenda-status-contract 7.5)
const PLACEHOLDER_DECISION_TEXT =
  "직접 결정으로 표시했어요. 결정 내용을 적어 주세요";

type RowState = DecisionPoint["status"] | "discussing";

/** 디자인 QA 158 안건 패널: 결정할 사항 상태 글자 */
const ROW_LABELS: Record<RowState, string> = {
  discussing: "논의 중",
  notDiscussed: "논의 전",
  decided: "결정",
  undecided: "미결",
  decisionCheck: "확인 필요",
};

/** 결정 내용 수정, 결정으로 확정하기 칸 (기존 카드 안 수정 칸을 패널로 옮김) */
function DecisionEditor({
  decision,
  isConfirming,
  onSave,
  onCancel,
}: {
  decision: DecisionPoint;
  isConfirming: boolean;
  onSave: (summary: string) => void;
  onCancel: () => void;
}) {
  // 서버의 고정 문구("직접 결정으로 표시했어요…")는 내용이 아니라 빈칸으로 둔다
  const [draft, setDraft] = useState(() =>
    decision.summary === PLACEHOLDER_DECISION_TEXT
      ? ""
      : (decision.summary ?? ""),
  );
  const [error, setError] = useState<string>();
  const save = () => {
    if (!draft.trim()) {
      setError(EMPTY_SUMMARY_MESSAGE);
      return;
    }
    onSave(draft.trim());
  };

  return (
    <li className={styles.editor}>
      <p className={styles.editHeading}>
        {isConfirming ? "결정으로 확정하기" : "결정 내용 수정"}
      </p>
      <label className={styles.editField}>
        <span className={styles.editLabel}>결정할 사항</span>
        <input className={styles.input} value={decision.title} readOnly />
      </label>
      <label className={styles.editField}>
        <span className={styles.editLabel}>결정 내용</span>
        <input
          className={`${styles.input} ${styles.inputFocus}`}
          value={draft}
          placeholder="정한 내용을 한 줄로 적어 주세요"
          autoFocus
          onChange={(event) => {
            setDraft(event.target.value);
            setError(undefined);
          }}
          onKeyDown={(event) => {
            // 한글 조합 중 Enter는 글자를 끝내는 것이라 저장하지 않는다
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              save();
            } else if (event.key === "Escape") {
              onCancel();
            }
          }}
        />
      </label>
      {error && <p className={styles.error}>{error}</p>}
      <p className={styles.editNote}>
        수정하면 참석자 화면과 회의록에 바로 반영돼요
      </p>
      <div className={styles.editFooter}>
        <button type="button" className={styles.textButton} onClick={onCancel}>
          취소
        </button>
        <button type="button" className={styles.smallSecondary} onClick={save}>
          {isConfirming ? "확정" : "저장"}
        </button>
      </div>
    </li>
  );
}

/** 회의 중 결정할 사항 더하기: 목록 끝에 수정 칸과 같은 모양의 칸이 열린다 */
function NewDecisionEditor({
  onAdd,
  onClose,
}: {
  onAdd: (content: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    const content = draft.trim();
    if (!content) {
      setError("결정할 사항을 입력해 주세요");
      return;
    }
    if (content.length > DECISION_MAX_LENGTH) {
      setError("결정할 사항은 200자 이하로 입력해 주세요");
      return;
    }
    setIsSaving(true);
    const isAdded = await onAdd(content);
    setIsSaving(false);
    if (isAdded) {
      onClose();
    }
  };

  return (
    <li className={styles.editor}>
      <p className={styles.editHeading}>결정할 사항 추가</p>
      <label className={styles.editField}>
        <span className={styles.editLabel}>결정할 사항</span>
        <input
          className={`${styles.input} ${styles.inputFocus}`}
          value={draft}
          placeholder="이 안건에서 정해야 할 것을 한 줄로 적어 주세요"
          maxLength={DECISION_MAX_LENGTH}
          autoFocus
          onChange={(event) => {
            setDraft(event.target.value);
            setError(undefined);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              void save();
            } else if (event.key === "Escape") {
              onClose();
            }
          }}
        />
      </label>
      {error && <p className={styles.error}>{error}</p>}
      <p className={styles.editNote}>
        추가하면 참석자 화면에 바로 보이고 AI가 함께 정리해요
      </p>
      <div className={styles.editFooter}>
        <button type="button" className={styles.textButton} onClick={onClose}>
          취소
        </button>
        <button
          type="button"
          className={styles.smallSecondary}
          disabled={isSaving}
          onClick={() => void save()}
        >
          추가
        </button>
      </div>
    </li>
  );
}

interface DecisionRowProps {
  decision: DecisionPoint;
  state: RowState;
  isSelected: boolean;
  canEdit: boolean;
  onSelect: () => void;
  onSave: (summary: string, confirmed: boolean) => void;
  onChangeStatus: (status: DecisionStatusEdit) => void;
}

/**
 * 디자인 QA 158 결정할 사항 한 줄: 상태 · 내용 · 결정 요약. 회의록 작성자는 ⋮ 메뉴로 결정 확정, 결정 내용 수정, 근거 보기를 한다 (REQ-124~126).
 * QA 165 AI가 결정을 정리해 결정 요약이 새로 생기면 파란 빛이 한 번 지나간다
 */
function DecisionRow({
  decision,
  state,
  isSelected,
  canEdit,
  onSelect,
  onSave,
  onChangeStatus,
}: DecisionRowProps) {
  const [editing, setEditing] = useState<"edit" | "confirm" | null>(null);
  // 메뉴는 패널 스크롤에 잘리지 않게 화면 기준으로 ⋮ 버튼 오른쪽에 띄운다 (디자인 Live_07: 결정할 사항 옆)
  const [menuPosition, setMenuPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const isMenuOpen = menuPosition !== null;
  const menuAnchorRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setMenuPosition(null), []);
  // 처음 그릴 때 이미 있던 결정 요약에는 효과를 주지 않는다
  const hasDetail = state === "decided" && Boolean(decision.summary);
  const hadDetailRef = useRef(hasDetail);
  const [isNew, setIsNew] = useState(false);
  useEffect(() => {
    if (hasDetail && !hadDetailRef.current) {
      setIsNew(true);
    }
    hadDetailRef.current = hasDetail;
  }, [hasDetail]);

  if (editing) {
    return (
      <DecisionEditor
        decision={decision}
        isConfirming={editing === "confirm"}
        onCancel={() => setEditing(null)}
        onSave={(summary) => {
          // 저장하면 결정 내용과 함께 상태도 결정으로 보낸다 (MeetingRoomPage saveDecision)
          onSave(summary, editing === "confirm");
          setEditing(null);
        }}
      />
    );
  }

  const menuItems = [
    state === "decided"
      ? {
          label: "미결로 되돌리기",
          icon: pauseIcon,
          onSelect: () => onChangeStatus("UNDECIDED"),
          gtm: "nn_decision_undecide",
        }
      : {
          label: "결정으로 확정하기",
          icon: checkIcon,
          // QA 131 AI가 결정 확인 필요로 본 사항은 결정 후보 문장이 있어 바로 확정한다. 그 밖(미결, 논의 전)은 결정 내용부터 적게 한다
          onSelect: () =>
            decision.status === "decisionCheck"
              ? onChangeStatus("DECIDED")
              : setEditing("confirm"),
          gtm: "nn_decision_confirm",
        },
    {
      label: "결정 내용 수정하기",
      icon: editIcon,
      onSelect: () => setEditing("edit"),
      gtm: "nn_decision_edit",
    },
    {
      label: "근거 발언 보기",
      icon: evidenceIcon,
      onSelect,
      gtm: "nn_decision_evidence",
    },
    // 디자인 07 상태 모음 11/25 (MSG-131): 직접 정한 결정에만 [AI에게 다시 맡기기]
    ...(decision.statusEdited
      ? [
          {
            label: "AI에게 다시 맡기기",
            icon: aiIcon,
            onSelect: () => onChangeStatus("AUTO"),
            gtm: "nn_decision_revert_ai",
          },
        ]
      : []),
  ];

  return (
    <li
      className={[
        styles.decision,
        styles[state],
        isSelected ? styles.selected : "",
        isNew ? styles.fresh : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) {
          setIsNew(false);
        }
      }}
    >
      <span className={styles.shimmer} aria-hidden="true" />
      <button
        type="button"
        className={styles.decisionRow}
        aria-pressed={isSelected}
        onClick={onSelect}
        data-gtm="nn_decision_card"
      >
        <span className={styles.decisionStatus}>{ROW_LABELS[state]}</span>
        <span className={styles.decisionTexts}>
          <span className={styles.decisionTitle}>{decision.title}</span>
          {hasDetail && (
            <span className={styles.decisionDetail}>
              {decision.summary}
              {/* QA 130 결정인데 확인 필요: 결정 내용은 그대로 두고 표시만 덧붙인다 */}
              {decision.needsCheck && (
                <span className={styles.needsCheck}> · 확인 필요</span>
              )}
            </span>
          )}
        </span>
      </button>
      {canEdit && (
        <div className={styles.decisionActions}>
          <button
            ref={menuAnchorRef}
            type="button"
            className={[
              styles.moreButton,
              isMenuOpen ? styles.moreButtonActive : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-label={`${decision.title} 메뉴`}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            onClick={() => {
              const rect = menuAnchorRef.current?.getBoundingClientRect();
              setMenuPosition((position) =>
                position || !rect
                  ? null
                  : { top: rect.top, left: rect.right + MENU_GAP },
              );
            }}
          >
            <Icon src={moreIcon} size={ICON_SIZE} />
          </button>
          {menuPosition && (
            <div className={styles.menuLayer} style={menuPosition}>
              <ActionMenu
                label={`${decision.title} 메뉴`}
                anchorRef={menuAnchorRef}
                className={styles.decisionMenu}
                items={menuItems.map((item) => ({
                  ...item,
                  onSelect: () => {
                    closeMenu();
                    item.onSelect();
                  },
                }))}
                onClose={closeMenu}
              />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

interface AgendaPanelProps {
  agendas: RoomAgenda[];
  /** 가운데에 연 안건 (결정할 사항을 펼친다) */
  focusedAgendaId?: string;
  currentAgendaId?: string;
  selectedDecisionId?: string;
  /** 회의록 작성자, 진행 중 */
  canEdit: boolean;
  onSelect: (agendaId: string) => void;
  /** 넘기면 회의록 작성자가 안건을 더하고, 이름을 바꾸고, 지운다 (REQ-172~173) */
  onAdd?: () => void;
  onRename?: (agendaId: string) => void;
  onDelete?: (agendaId: string) => void;
  onSelectDecision: (decisionId: string) => void;
  onSaveDecision: (
    decisionId: string,
    summary: string,
    confirmed: boolean,
  ) => void;
  onChangeDecisionStatus: (
    agendaId: string,
    decisionId: string,
    status: DecisionStatusEdit,
  ) => void;
  /** 결정할 사항 더하기 (안건당 5개까지). 성공하면 true */
  onAddDecision?: (agendaId: string, content: string) => Promise<boolean>;
}

function decidedCountOf(agenda: RoomAgenda) {
  return agenda.decisionPoints.filter(({ status }) => status === "decided")
    .length;
}

/** 접힌 안건 옆 회색 글자: 결정된 안건은 결정 수, 미결 안건은 미결 */
function collapsedMeta(agenda: RoomAgenda) {
  if (agenda.status === "decided") {
    return `· 결정 ${decidedCountOf(agenda)}`;
  }
  if (agenda.status === "undecided") {
    return "· 미결";
  }
  if (agenda.status === "decisionCheck") {
    return "· 확인 필요";
  }
  return undefined;
}

/**
 * 디자인 QA 158 "오늘의 안건" 패널 (회의 중 화면 개선 12/13): 완료 수와 진행 막대, 안건 타임라인.
 * 가운데에 연 안건의 결정할 사항을 펼쳐 상태, 내용, 결정 요약을 보여 준다
 */
export default function AgendaPanel({
  agendas,
  focusedAgendaId,
  currentAgendaId,
  selectedDecisionId,
  canEdit,
  onSelect,
  onAdd,
  onRename,
  onDelete,
  onSelectDecision,
  onSaveDecision,
  onChangeDecisionStatus,
  onAddDecision,
}: AgendaPanelProps) {
  const [menuAgendaId, setMenuAgendaId] = useState<string | null>(null);
  const menuAnchorRef = useRef<HTMLButtonElement | null>(null);
  const [addingAgendaId, setAddingAgendaId] = useState<string>();
  const hasMenu = Boolean(onRename || onDelete);
  const doneCount = agendas.filter(({ status }) => status === "decided").length;

  return (
    <nav className={styles.panel} aria-labelledby="agenda-status-title">
      <div className={styles.header}>
        <h2 id="agenda-status-title" className={styles.title}>
          오늘의 안건
        </h2>
        {onAdd && (
          <button
            type="button"
            className={styles.addButton}
            aria-label="안건 추가"
            onClick={onAdd}
          >
            <Icon src={addIcon} size={ICON_SIZE} />
          </button>
        )}
      </div>
      <div className={styles.body}>
        {agendas.length === 0 ? (
          // QA 157 디자인 "회의 중 · 안건 없이 시작"
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>아직 등록된 안건이 없어요</p>
            <p className={styles.emptyText}>
              직접 추가하거나 AI의 제안을 받을 수 있어요.
            </p>
          </div>
        ) : (
          <>
            <div className={styles.progress}>
              <span className={styles.progressLabel}>안건</span>
              <span className={styles.progressBar}>
                <span
                  className={styles.progressValue}
                  style={{ width: `${(doneCount / agendas.length) * 100}%` }}
                />
              </span>
              <span className={styles.progressCount}>
                {doneCount} / {agendas.length} 완료
              </span>
            </div>
            <ol className={styles.timeline}>
              {agendas.map((agenda, index) => {
                const isCurrent = agenda.id === currentAgendaId;
                const isOpen = agenda.id === focusedAgendaId;
                const isDone = !isCurrent && agenda.status === "decided";
                const marker = isCurrent
                  ? markerCurrent
                  : isDone
                    ? markerDone
                    : markerNext;
                const isLast = index === agendas.length - 1;
                // 지금 논의 중인 안건이면 아직 정하지 않은 첫 결정할 사항을 "논의 중"으로 보여 준다
                const discussingId = isCurrent
                  ? agenda.decisionPoints.find(
                      ({ status }) => status === "notDiscussed",
                    )?.id
                  : undefined;
                const canAddDecision =
                  canEdit &&
                  onAddDecision &&
                  agenda.decisionPoints.length < DECISION_MAX_COUNT;
                const meta = collapsedMeta(agenda);

                return (
                  <li key={agenda.id} className={styles.agenda}>
                    <span className={styles.track} aria-hidden="true">
                      <img className={styles.marker} src={marker} alt="" />
                      {!isLast && <span className={styles.line} />}
                    </span>
                    <div
                      className={[
                        styles.content,
                        isOpen ? styles.contentOpen : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {isOpen ? (
                        <div className={styles.openTitleRow}>
                          <button
                            type="button"
                            className={styles.openTitle}
                            aria-current="true"
                            ref={
                              menuAgendaId === agenda.id
                                ? menuAnchorRef
                                : undefined
                            }
                            aria-haspopup={hasMenu ? "menu" : undefined}
                            aria-expanded={
                              hasMenu ? menuAgendaId === agenda.id : undefined
                            }
                            onClick={() => {
                              onSelect(agenda.id);
                              // 피그마 프론트 "회의 중 안건 메뉴" (REQ-173): 회의록 작성자는 펼친 안건 제목을 눌러 메뉴를 연다
                              if (hasMenu) {
                                setMenuAgendaId((current) =>
                                  current === agenda.id ? null : agenda.id,
                                );
                              }
                            }}
                          >
                            {agenda.title}
                          </button>
                          {canAddDecision && (
                            <button
                              type="button"
                              className={styles.addDecision}
                              onClick={() => setAddingAgendaId(agenda.id)}
                            >
                              + 추가
                            </button>
                          )}
                          {menuAgendaId === agenda.id && (
                            <ActionMenu
                              label={`${agenda.title} 메뉴`}
                              anchorRef={menuAnchorRef}
                              className={styles.agendaMenu}
                              onClose={() => setMenuAgendaId(null)}
                              items={[
                                ...(onRename
                                  ? [
                                      {
                                        label: "안건 수정하기",
                                        icon: editIcon,
                                        onSelect: () => onRename(agenda.id),
                                      },
                                    ]
                                  : []),
                                ...(onDelete && agendas.length > 1
                                  ? [
                                      {
                                        label: "안건 삭제",
                                        icon: deleteIcon,
                                        isDanger: true,
                                        onSelect: () => onDelete(agenda.id),
                                      },
                                    ]
                                  : []),
                              ].map((item) => ({
                                ...item,
                                onSelect: () => {
                                  setMenuAgendaId(null);
                                  item.onSelect();
                                },
                              }))}
                            />
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          className={styles.collapsedRow}
                          onClick={() => onSelect(agenda.id)}
                        >
                          <span
                            className={[
                              styles.collapsedTitle,
                              isDone ? styles.collapsedDone : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            {agenda.title}
                          </span>
                          {meta && (
                            <span className={styles.collapsedMeta}>{meta}</span>
                          )}
                          <Icon
                            src={chevronIcon}
                            size={ICON_SIZE}
                            className={styles.chevron}
                          />
                        </button>
                      )}
                      {/* 결정할 사항 0개면 목록을 숨긴다 */}
                      {isOpen &&
                        (agenda.decisionPoints.length > 0 ||
                          addingAgendaId === agenda.id) && (
                          <ul className={styles.decisions}>
                            {agenda.decisionPoints.map((decision) => (
                              <DecisionRow
                                key={decision.id}
                                decision={decision}
                                state={
                                  decision.id === discussingId
                                    ? "discussing"
                                    : decision.status
                                }
                                isSelected={decision.id === selectedDecisionId}
                                canEdit={canEdit}
                                onSelect={() => onSelectDecision(decision.id)}
                                onSave={(summary, confirmed) =>
                                  onSaveDecision(
                                    decision.id,
                                    summary,
                                    confirmed,
                                  )
                                }
                                onChangeStatus={(status) =>
                                  onChangeDecisionStatus(
                                    agenda.id,
                                    decision.id,
                                    status,
                                  )
                                }
                              />
                            ))}
                            {canAddDecision && addingAgendaId === agenda.id && (
                              <NewDecisionEditor
                                onAdd={(content) =>
                                  onAddDecision(agenda.id, content)
                                }
                                onClose={() => setAddingAgendaId(undefined)}
                              />
                            )}
                          </ul>
                        )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </div>
    </nav>
  );
}
