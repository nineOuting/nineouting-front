import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { errorMessage } from '../../api/client';
import { createMinutesTemplate, deleteMinutesTemplate, listMinutesTemplates, setTemplateFavorite } from '../../api/minutes';
import { listMyWorkspaces } from '../../api/workspace';
import addIcon from '../../assets/icons/add-sm.svg';
import copyIcon from '../../assets/icons/copy.svg';
import deleteIcon from '../../assets/icons/delete.svg';
import editIcon from '../../assets/icons/edit.svg';
import moreIcon from '../../assets/icons/more-vert.svg';
import starFillIcon from '../../assets/icons/star-fill.svg';
import starOutlineIcon from '../../assets/icons/star-outline.svg';
import uploadIcon from '../../assets/icons/upload-file.svg';
import { useAppShell } from '../../components/useAppShell';
import ConfirmDialog from '../../components/ConfirmDialog';
import Icon from '../../components/Icon';
import Toast, { type ToastMessage } from '../../components/Toast';
import type { MinutesTemplate } from '../../types/template';
import type { WorkspaceSummary } from '../../types/workspace';
import TemplatePaper, { PAPER_WIDTH } from '../meeting/TemplatePaper';
import ActionMenu from '../workspace/ActionMenu';
import TemplateImportModal from './TemplateImportModal';
import styles from './TemplateListPage.module.css';

const BUTTON_ICON_SIZE = 16;
const ICON_SIZE = 20;
const SAVED_MESSAGE = '양식을 저장했어요.';
// 서버 양식 이름 한도 (TemplateRequest 50자). 100이면 긴 이름 복제가 400으로 실패했다 (2026-11-30)
const NAME_MAX_LENGTH = 50;
const COPY_SUFFIX = ' (사본)';
// 카드 미리보기 종이 너비. 실제 A4 종이(794px)를 이만큼 줄여 첫 쪽 윗부분을 보여 준다
const CARD_PAGE_WIDTH = 140;

type SortOrder = 'recent' | 'name';

interface TemplateCardProps {
  template: MinutesTemplate;
  onToggleFavorite: () => void;
  onEdit?: () => void;
  onDuplicate: () => void;
  onDelete?: () => void;
  /** 워크스페이스 양식이면 그 워크스페이스 이름 (카드 아래 "{이름} 양식") */
  workspaceName?: string;
  /** 고칠 수 없는 워크스페이스 양식을 눌렀을 때 (소유자가 아닌 멤버) */
  onLockedEdit?: () => void;
}

/** 디자인 TemplateListPage 카드 "11/10 수정". 수정 시각이 없으면 항목 개수 */
function modifiedLabel(template: MinutesTemplate) {
  if (!template.updatedAt) {
    return `항목 ${template.items.length}개`;
  }
  const [, month, day] = template.updatedAt.slice(0, 10).split('-');
  return `${month}/${day} 수정`;
}

/** 디자인 Version02 TemplateCard: 위 미리보기(회색 바탕 위 종이) + 즐겨찾기, 아래 이름·설명·구분 + 더보기 메뉴 */
function TemplateCard({
  template,
  onToggleFavorite,
  onEdit,
  onDuplicate,
  onDelete,
  workspaceName,
  onLockedEdit,
}: TemplateCardProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuAnchorRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => setIsMenuOpen(false), []);
  // 공유받은 양식(REQ-199)은 고칠 수 없고 복제만 된다. 기본 양식은 카드를 누르면 내 기본 양식으로 고치고(QA 64),
  // ⋮ 메뉴는 복제만 둔다 (디자인 09 "기본 양식 ⋮ 메뉴", REQ-121)
  // 워크스페이스 양식은 소유자에게는 고칠 수 있는 양식 (2026-11-29). 소유자가 아니면 onEdit이 없다
  const isReadOnly = Boolean(template.shared) && !onEdit;
  // 워크스페이스 양식 카드: 제목은 원본 양식 이름 그대로 (2026-11-30 사용자 요청, 예전 "{워크스페이스 이름} 기본 양식"),
  // 아래 칩 "{워크스페이스 이름}" + "공유 양식". 썸네일 종이 제목도 같은 제목. 복제 이름은 "{양식 이름} (사본)"
  const isWorkspaceTemplate = Boolean(template.workspaceId);
  const title = template.name;
  // QA 139 복제 항목 이름은 양식 종류와 상관없이 "내 양식으로 복제"
  const duplicateItem = { label: '내 양식으로 복제', icon: copyIcon, onSelect: onDuplicate };
  const menuItems = isReadOnly || template.isDefault
    ? [duplicateItem]
    : [
        ...(onEdit ? [{ label: '수정', icon: editIcon, onSelect: onEdit, gtm: 'nn_template_edit_start' }] : []),
        duplicateItem,
        ...(onDelete ? [{ label: '삭제', icon: deleteIcon, isDanger: true, onSelect: onDelete }] : []),
      ];

  return (
    <li className={styles.card}>
      <button
        type="button"
        className={styles.preview}
        aria-label={`${template.name} ${isReadOnly ? '복제해서 만들기' : '수정'}`}
        // 소유자가 아닌 멤버가 워크스페이스 양식을 누르면 안내만 (복제는 ⋮ 메뉴에서)
        onClick={onLockedEdit ?? (isReadOnly ? onDuplicate : onEdit)}
        data-gtm={isReadOnly || !onEdit ? undefined : 'nn_template_edit_start'}
      >
        {/* 실제 양식(항목, 글자 크기와 색, 여백, 머리말, 배경)을 줄여 보여 준다. 회의 대기 양식 카드와 같은 종이 */}
        <span className={styles.cardPage} aria-hidden="true">
          <TemplatePaper
            name={title}
            items={template.items}
            layout={template.layout}
            scale={CARD_PAGE_WIDTH / PAPER_WIDTH}
            tiny
          />
        </span>
      </button>
      <button
        type="button"
        className={styles.favorite}
        aria-label={template.favorite ? `${template.name} 즐겨찾기 해제` : `${template.name} 즐겨찾기`}
        aria-pressed={template.favorite}
        onClick={onToggleFavorite}
      >
        <Icon src={template.favorite ? starFillIcon : starOutlineIcon} size={ICON_SIZE} />
      </button>
      <div className={styles.info}>
        <div className={styles.nameRow}>
          <p className={styles.name}>{title}</p>
          <div className={styles.menuAnchor}>
            <button
              ref={menuAnchorRef}
              type="button"
              className={styles.iconButton}
              aria-label={`${template.name} 더보기`}
              aria-haspopup="menu"
              aria-expanded={isMenuOpen}
              onClick={() => setIsMenuOpen((open) => !open)}
            >
              <Icon src={moreIcon} size={ICON_SIZE} />
            </button>
            {isMenuOpen && (
              <ActionMenu
                label={`${template.name} 메뉴`}
                anchorRef={menuAnchorRef}
                className={styles.cardMenu}
                items={menuItems.map((item) => ({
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
        </div>
        <p className={styles.description}>
          {template.description || template.items.map(({ title }) => title).join(', ')}
        </p>
        <p className={styles.metaRow}>
          {/* 2026-11-29 사용자 요청: 내 양식 카드는 "내 양식" 칩을 빼고 수정 날짜만 */}
          {(template.isDefault || template.shared) && (
            // 워크스페이스 양식 칩은 보라 (2026-11-30 디자인 TypeBadge: 다크 #180C5F, 라이트 연보라 = --primary-subtle)
            <span
              className={[styles.kind, (template.isDefault || isReadOnly) && !isWorkspaceTemplate ? styles.kindDefault : '']
                .filter(Boolean)
                .join(' ')}
            >
              {template.isDefault
                ? '기본 양식'
                : template.workspaceId
                  ? (workspaceName ?? '워크스페이스')
                  : '공유 양식'}
            </span>
          )}
          <span className={styles.meta}>
            {template.isDefault
              ? '기본 제공'
              : isWorkspaceTemplate
                ? '공유 양식'
                : template.shared
                  ? '워크스페이스 기본 양식'
                  : modifiedLabel(template)}
          </span>
        </p>
      </div>
    </li>
  );
}

/**
 * REQ-119~121, 123 디자인 Version02 TemplateListPage: 기본 양식과 내 양식을 나눠 미리보기 카드로 보여 준다.
 * 기본 양식을 누르면 다른 양식처럼 편집 화면으로 간다. 저장하면 내 기본 양식이 된다 (QA 64)
 */
export default function TemplateListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  // null이면 불러오는 중
  const [templates, setTemplates] = useState<MinutesTemplate[] | null>(null);
  // 워크스페이스 양식의 이름, 소유자 여부. 못 받으면 비워 두고 고칠 수 없는 것으로 본다
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [sortOrder, setSortOrder] = useState<SortOrder>('recent');
  const [deleting, setDeleting] = useState<MinutesTemplate | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(() =>
    (location.state as { saved?: boolean } | null)?.saved ? { text: SAVED_MESSAGE, variant: 'success' } : null,
  );
  const closeToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    let isCurrent = true;
    listMinutesTemplates()
      .then((list) => isCurrent && setTemplates(list))
      .catch((error: unknown) => isCurrent && setToast({ text: errorMessage(error), variant: 'error' }));
    listMyWorkspaces()
      .then((list) => isCurrent && setWorkspaces(list))
      .catch(() => undefined);
    return () => {
      isCurrent = false;
    };
  }, []);

  const replace = (templateId: number, patch: Partial<MinutesTemplate>) =>
    setTemplates((prev) => prev && prev.map((one) => (one.templateId === templateId ? { ...one, ...patch } : one)));

  /** REQ-123 즐겨찾기는 바로 반영하고 실패하면 되돌린다 */
  const toggleFavorite = async (template: MinutesTemplate) => {
    replace(template.templateId, { favorite: !template.favorite });
    try {
      await setTemplateFavorite(template.templateId, !template.favorite);
    } catch (error) {
      replace(template.templateId, { favorite: template.favorite });
      setToast({ text: errorMessage(error), variant: 'error' });
    }
  };

  /** 피그마 프론트 "양식 복제 완료": 바로 "OOO (사본)"을 내 양식으로 만들고 토스트만 띄운다 */
  const duplicate = async (template: MinutesTemplate) => {
    try {
      const copied = await createMinutesTemplate({
        // 이름이 길면 원래 이름을 줄여 "(사본)"은 남긴다
        name: template.name.slice(0, NAME_MAX_LENGTH - COPY_SUFFIX.length) + COPY_SUFFIX,
        description: template.description,
        items: template.items,
        layout: template.layout,
      });
      setTemplates((prev) => prev && [...prev, copied]);
      setToast({ text: `'${copied.name}'을 만들었어요`, variant: 'success' });
    } catch (error) {
      setToast({ text: errorMessage(error), variant: 'error' });
    }
  };

  const remove = async (template: MinutesTemplate) => {
    try {
      await deleteMinutesTemplate(template.templateId);
      setTemplates((prev) => prev && prev.filter(({ templateId }) => templateId !== template.templateId));
      setToast({ text: '양식을 삭제했어요.', variant: 'info' });
    } catch (error) {
      setToast({ text: errorMessage(error), variant: 'error' });
    } finally {
      setDeleting(null);
    }
  };

  const sorted = [...(templates ?? [])].sort((a, b) =>
    sortOrder === 'name'
      ? a.name.localeCompare(b.name, 'ko')
      : (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || b.templateId - a.templateId,
  );
  // 공유받은 양식은 기본 양식 쪽에 함께 둔다 (내가 만든 양식이 아니다)
  const defaults = sorted.filter(({ isDefault, shared }) => isDefault || shared);
  const mine = sorted.filter(({ isDefault, shared }) => !isDefault && !shared);

  const renderCard = (template: MinutesTemplate) => {
    // 워크스페이스 양식은 그 워크스페이스 소유자만 고친다 (2026-11-29 사용자 요청)
    const workspace = template.workspaceId
      ? workspaces.find(({ workspaceId }) => workspaceId === template.workspaceId)
      : undefined;
    const canEdit = !template.shared || Boolean(template.workspaceId && workspace?.isOwner);
    return (
      <TemplateCard
        key={template.templateId}
        template={template}
        workspaceName={workspace?.name}
        onToggleFavorite={() => void toggleFavorite(template)}
        onEdit={canEdit ? () => navigate(`/templates/${template.templateId}/edit`) : undefined}
        onLockedEdit={
          template.workspaceId && !canEdit
            ? () =>
                // MSG-133 (2026-11-29 디자인)
                setToast({
                  text: '워크스페이스 기본 양식은 소유자만 편집할 수 있어요. 복제해서 내 양식으로 편집해 보세요.',
                  variant: 'info',
                })
            : undefined
        }
        onDuplicate={() => void duplicate(template)}
        onDelete={template.isDefault || template.shared ? undefined : () => setDeleting(template)}
      />
    );
  };

  useAppShell({ className: styles.page });

  return (
    <>
      {toast && <Toast message={toast} onClose={closeToast} />}
      <div className={styles.head}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>회의록 양식</h1>
          <p className={styles.subtitle}>회의록 양식을 만들고, 수정하거나 관리할 수 있어요.</p>
        </div>
        <div className={styles.headActions}>
          <button type="button" className={styles.secondaryButton} onClick={() => setIsImportOpen(true)} data-gtm="nn_template_import_open" data-tutorial="tpl-import">
            <Icon src={uploadIcon} size={ICON_SIZE} />
            양식 가져오기
          </button>
          <button type="button" className={styles.primaryButton} onClick={() => navigate('/templates/new')} data-gtm="nn_template_new">
            <Icon src={addIcon} size={BUTTON_ICON_SIZE} />
            새 양식 만들기
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <p className={styles.count}>{templates ? `${templates.length}개의 양식` : ''}</p>
        <select
          className={styles.sort}
          aria-label="양식 정렬"
          value={sortOrder}
          onChange={(event) => setSortOrder(event.target.value as SortOrder)}
        >
          <option value="recent">최신순</option>
          <option value="name">이름순</option>
        </select>
      </div>

      {/* REQ-178 불러오는 동안: 맨 위 묶음 제목 "기본 양식"은 고정 글자라 진짜로 그리고, 카드는 회색 자리 없이 받으면 채운다.
          (제목 없이 그리면 받은 뒤 카드가 제목 높이만큼 내려간다). "내 양식"은 기본 양식 카드 아래라 받은 뒤에 그린다 */}
      {templates === null && (
        <section className={styles.section} aria-busy="true">
          <h2 className={styles.sectionTitle}>기본 양식</h2>
        </section>
      )}

      {defaults.length > 0 && (
        <section className={styles.section} data-tutorial="tpl-default" data-tutorial-fit>
          <h2 className={styles.sectionTitle}>기본 양식</h2>
          <ul className={styles.grid}>{defaults.map(renderCard)}</ul>
        </section>
      )}

      {templates && (
        <section className={styles.section} data-tutorial="tpl-mine">
          <h2 className={styles.sectionTitle}>내 양식</h2>
          {mine.length > 0 ? (
            <ul className={styles.grid}>{mine.map(renderCard)}</ul>
          ) : (
            <p className={styles.empty}>아직 만든 양식이 없어요. 기본 양식을 복제하거나 새 양식을 만들어 보세요.</p>
          )}
        </section>
      )}

      {deleting && (
        <ConfirmDialog
          title={`'${deleting.name}' 양식을 삭제할까요?`}
          message="이미 이 양식으로 만든 회의록은 그대로 남아요."
          cancelLabel="취소"
          confirmLabel="삭제"
          isDanger
          onConfirm={() => remove(deleting)}
          onCancel={() => setDeleting(null)}
        />
      )}
      {isImportOpen && (
        <TemplateImportModal
          onClose={() => setIsImportOpen(false)}
          // REQ-195 가져오면 바로 새 양식으로 저장된다. 편집 화면으로 가지 않고 목록을 새로 고친다 (2026-11-24 결정)
          onImported={(_templateId, name) => {
            setIsImportOpen(false);
            // 임시 문구 (2026-11-24, 기획에서 정하는 중)
            setToast({ text: `'${name}' 양식을 가져왔어요`, variant: 'success' });
            listMinutesTemplates()
              .then(setTemplates)
              .catch((error: unknown) => setToast({ text: errorMessage(error), variant: 'error' }));
          }}
        />
      )}
    </>
  );
}
