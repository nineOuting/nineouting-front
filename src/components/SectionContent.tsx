import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { ItemSettings } from '../types/template';
import { CELL_SEPARATOR, PAPER_FONT_SCALE, shiftColumnBorder, toHundred, validColumnWidths } from '../utils/templateSettings';
import checkboxOffIcon from '../assets/icons/checkbox-off.svg';
import Icon from './Icon';
import RichTextField from './RichTextField';
import styles from './SectionContent.module.css';

const MAX_CONTENT_LENGTH = 20000;
// 디자인 DocActionList의 CheckboxOffIcon 16px
const CHECKBOX_ICON_SIZE = 16;
/** 할 일 줄 끝의 "(담당자, 기한)"을 떼어 오른쪽에 따로 보인다 */
const CHECKLIST_META = /^(.*?)\s*(\([^()]*\))\s*$/;
const LIST_MARKER = /^\s*[-*•]\s+/;

interface SectionContentProps {
  settings: ItemSettings;
  content: string;
  /** 칸 이름 (화면 읽기 프로그램용) */
  label: string;
  editable?: boolean;
  placeholder?: string;
  /** REQ-194 줄글 칸에 서식을 쓸지 (회의록 응답의 richText). 끄면 예전처럼 서식 없는 입력 칸 */
  richText?: boolean;
  /** 서식을 담은 HTML. 없으면 null */
  richContent?: string | null;
  /** 서식 칸이면 richContent도 함께 준다. 아니면 null (예전 서식은 지운다) */
  onChange?: (content: string, richContent: string | null) => void;
  /** 표 머리 행(열 이름)만 그 자리에서 고친다 (양식 편집 미리보기, SCRUM-430). 내용 행은 그대로 보인다 */
  header?: TableHeaderEdit;
}

export interface TableHeaderEdit {
  /** 열 자리마다 입력값 (비운 열은 "") */
  values: string[];
  maxLength: number;
  /** 이름이 겹쳐 빨간 밑줄을 보일 열 자리 */
  invalid: Set<number>;
  onChange: (col: number, value: string) => void;
  /** 있으면 머리 칸 경계를 끌어 열 너비를 바꾼다 (SCRUM-430). undefined를 주면 정한 너비를 지운다 (손잡이 더블클릭) */
  onResize?: (widths: number[] | undefined) => void;
}

// 열 너비 손잡이를 키보드 ←/→로 옮길 때 한 번에 움직이는 폭 (%)
const RESIZE_KEY_STEP = 1;

/** 서식 없이 저장된 글을 서식 칸에 넣을 HTML로 바꾼다 */
function textToHtml(text: string) {
  const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return escaped.replaceAll('\n', '<br>');
}

/** 서식 없이 저장된 목록을 서식 칸에 넣을 HTML 목록으로 바꾼다 (한 줄이 한 항목, AI 초안의 "- "는 뗀다) */
function listToHtml(text: string) {
  const items = text
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => textToHtml(line.replace(LIST_MARKER, '')));
  return `<ul>${(items.length ? items : ['<br>']).map((item) => `<li>${item}</li>`).join('')}</ul>`;
}

/** "(김민지, 11/02)" → "김민지 · 11/02" (디자인 MinutesEditorPage 할 일 오른쪽) */
function formatChecklistMeta(meta: string) {
  return meta
    .replace(/^\(|\)$/g, '')
    .split(/\s*,\s*/)
    .filter(Boolean)
    .join(' · ');
}

/** 할 일 줄들: 네모 + 할 일 + 오른쪽 "담당자 · 기한". 읽기 화면과 편집 화면(평소 모양)이 같이 쓴다 */
function ChecklistView({ items, style }: { items: string[]; style?: CSSProperties }) {
  return (
    <ul className={styles.checklist} style={style}>
      {items.map((line, index) => {
        const [, task, meta] = line.match(CHECKLIST_META) ?? [line, line, ''];
        return (
          <li key={index}>
            <Icon src={checkboxOffIcon} size={CHECKBOX_ICON_SIZE} className={styles.box} />
            <span className={styles.task}>{task}</span>
            {meta && <span className={styles.meta}>{formatChecklistMeta(meta)}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** 글을 줄로 나눠 AI 초안의 "- "를 뗀다 */
function toItems(content: string) {
  return content
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => line.replace(LIST_MARKER, ''));
}

interface EditableChecklistProps {
  content: string;
  label: string;
  style?: CSSProperties;
  onChange?: (content: string, richContent: string | null) => void;
}

/**
 * 회의록 편집의 할 일 칸 (2026-12-03 요청). 평소에는 디자인처럼 오른쪽에 "담당자 · 기한"을 두고,
 * 누르면 "할 일 (담당자, 기한)" 글을 고치는 입력 칸으로 바뀐다. 저장 형식은 그대로다
 */
function EditableChecklist({ content, label, style, onChange }: EditableChecklistProps) {
  const [isEditing, setIsEditing] = useState(false);
  const items = toItems(content);
  if (isEditing || items.length === 0) {
    return (
      <textarea
        className={styles.textarea}
        style={style}
        aria-label={`${label} 내용`}
        placeholder="한 줄에 하나씩 입력해 주세요"
        maxLength={MAX_CONTENT_LENGTH}
        value={content}
        autoFocus={isEditing}
        onChange={(event) => onChange?.(event.target.value, null)}
        onBlur={() => setIsEditing(false)}
      />
    );
  }
  return (
    <div
      className={styles.checklistEdit}
      role="button"
      tabIndex={0}
      aria-label={`${label} 내용 고치기`}
      onClick={() => setIsEditing(true)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          setIsEditing(true);
        }
      }}
    >
      <ChecklistView items={items} style={style} />
    </div>
  );
}

/** 표 칸 입력의 높이를 내용에 맞춘다 (열 너비·확대가 바뀌어 다시 그릴 때도 맞춘다) */
function fitCellHeight(field: HTMLTextAreaElement | null) {
  if (!field) {
    return;
  }
  field.style.height = 'auto';
  field.style.height = `${field.scrollHeight}px`;
}

// 머리 행 + 빈 행 1개. 행 수는 양식에서 정하지 않고 내용 줄 수만큼 늘어난다 (디자인 09 11/27, SCRUM-430)
const MIN_TABLE_ROWS = 2;

/** 줄 = 행, 탭 = 열. 양식의 열 수보다 적으면 빈 칸으로 채운다. 예전에 저장한 행 수(table.rows)는 쓰지 않는다 */
function toGrid(content: string, settings: ItemSettings) {
  const lines = content ? content.split('\n').map((line) => line.split(CELL_SEPARATOR)) : [];
  const rows = Math.max(MIN_TABLE_ROWS, lines.length);
  const cols = Math.max(settings.table.cols, ...lines.map((line) => line.length), 1);
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => lines[r]?.[c] ?? ''));
}

/**
 * 양식 항목 설정(기록 방식·글자 크기·색·표)에 맞춰 칸 내용을 그린다. 회의록 작성 화면과 양식 편집 미리보기가 함께 쓴다.
 * 목록·체크리스트는 한 줄이 한 항목이고, 표는 줄 = 행, 탭 = 열로 저장한다 (서버 PDF와 같은 형식)
 */
export default function SectionContent({
  settings,
  content,
  label,
  editable = false,
  placeholder,
  richText = false,
  richContent = null,
  onChange,
  header,
}: SectionContentProps) {
  const style = { fontSize: settings.bodySize * PAPER_FONT_SCALE, color: settings.color };
  const tableRef = useRef<HTMLTableElement>(null);

  if (settings.recordType === 'TABLE') {
    const grid = toGrid(content, settings);
    // 양식에서 정한 열 너비 (SCRUM-430). 내용 칸 수가 양식 열 수보다 많으면 맞지 않아 내용에 맞춘 너비로 둔다
    const widths = validColumnWidths(settings.table, grid[0]?.length ?? settings.table.cols);
    /** 지금 보이는 열 너비 (%). 정한 값이 없으면 그려진 머리 칸 너비를 재서 합 100으로 맞춘다 */
    const currentWidths = () => {
      if (widths) {
        return widths;
      }
      const cells = [...(tableRef.current?.rows[0]?.cells ?? [])].map((cell) => cell.getBoundingClientRect().width);
      return toHundred(cells);
    };
    // 손잡이를 끄는 동안 마우스를 따라 그 경계 양옆 두 열 너비만 바꾼다. 비율이라 종이 확대율과 상관없다
    const startResize = (event: PointerEvent<HTMLSpanElement>, col: number) => {
      const onResize = header?.onResize;
      const table = tableRef.current;
      if (event.button !== 0 || !onResize || !table) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const handle = event.currentTarget;
      handle.setPointerCapture(event.pointerId);
      const start = currentWidths();
      const startX = event.clientX;
      const tableWidth = table.getBoundingClientRect().width || 1;
      const move = (moveEvent: globalThis.PointerEvent) =>
        onResize(shiftColumnBorder(start, col, ((moveEvent.clientX - startX) / tableWidth) * 100));
      const end = () => {
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', end);
        handle.removeEventListener('pointercancel', end);
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    };
    const change = (row: number, col: number, value: string) => {
      const next = grid.map((cells) => [...cells]);
      next[row][col] = value.replaceAll(CELL_SEPARATOR, ' ').replaceAll('\n', ' ');
      onChange?.(next.map((cells) => cells.join(CELL_SEPARATOR)).join('\n'), null);
    };
    return (
      // 열 너비 자동/수동 설정은 11/27에 뺐다. 예전에 저장한 autoWidth는 쓰지 않고 내용에 맞춰 너비를 정한다
      <table
        ref={tableRef}
        className={[styles.table, styles[`border${settings.table.border}`], widths ? styles.fixed : ''].filter(Boolean).join(' ')}
        style={style}
        aria-label={label}
      >
        {widths && (
          <colgroup>
            {widths.map((width, col) => (
              <col key={col} style={{ width: `${width}%` }} />
            ))}
          </colgroup>
        )}
        <tbody>
          {grid.map((cells, row) => (
            <tr key={row} style={row === 0 ? { background: settings.table.headerColor } : undefined}>
              {cells.map((cell, col) => (
                <td
                  key={col}
                  className={header && row === 0 ? styles.headerCell : undefined}
                  style={{ textAlign: settings.table.align.toLowerCase() as 'left' | 'center' | 'right' }}
                >
                  {header?.onResize && row === 0 && col < cells.length - 1 && (
                    // 오른쪽 경계 손잡이 (디자인 없음, SCRUM-430): 끌기, ←/→ 1%씩, 더블클릭하면 정한 너비를 지운다
                    <span
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`${label} ${col + 1}열과 ${col + 2}열 사이 너비 (끌기, 좌우 화살표, 더블클릭하면 처음대로)`}
                      aria-valuenow={widths ? Math.round(widths[col]) : undefined}
                      tabIndex={0}
                      className={styles.resizeHandle}
                      onPointerDown={(event) => startResize(event, col)}
                      onClick={(event) => event.stopPropagation()}
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        header.onResize?.(undefined);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                          event.preventDefault();
                          const step = event.key === 'ArrowLeft' ? -RESIZE_KEY_STEP : RESIZE_KEY_STEP;
                          header.onResize?.(shiftColumnBorder(currentWidths(), col, step));
                        }
                      }}
                    />
                  )}
                  {header && row === 0 ? (
                    // 비운 열은 AI가 초안을 만들 때 이름을 정한다
                    <input
                      data-edit={`column-${col}`}
                      className={[styles.cellInput, header.invalid.has(col) ? styles.cellInvalid : ''].filter(Boolean).join(' ')}
                      aria-label={`${label} ${col + 1}열 이름`}
                      aria-invalid={header.invalid.has(col) || undefined}
                      maxLength={header.maxLength}
                      placeholder={`열 ${col + 1}`}
                      value={header.values[col] ?? ''}
                      onChange={(event) => header.onChange(col, event.target.value)}
                    />
                  ) : editable ? (
                    // 칸 내용이 다 보이게 줄을 바꾸고 높이를 내용에 맞춘다 (2026-12-03 요청). 저장은 그대로 한 칸 한 줄
                    <textarea
                      ref={(field) => fitCellHeight(field)}
                      rows={1}
                      className={`${styles.cellInput} ${styles.cellText}`}
                      aria-label={`${label} ${row + 1}행 ${col + 1}열`}
                      value={cell}
                      onChange={(event) => {
                        fitCellHeight(event.currentTarget);
                        change(row, col, event.target.value);
                      }}
                      onKeyDown={(event) => {
                        // 칸 안 줄바꿈은 저장하지 않으므로 Enter로 줄을 넣지 않는다
                        if (event.key === 'Enter') {
                          event.preventDefault();
                        }
                      }}
                    />
                  ) : (
                    cell
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  // REQ-194 서식은 HTML로 저장한다. 줄글에 더해 목록 칸도 서식을 쓴다 (QA 58). 체크리스트, 표는 칸 모양 때문에 서식 없이 둔다
  const isRich = richText && (settings.recordType === 'FREE' || settings.recordType === 'LIST');
  if (editable && isRich) {
    return (
      <RichTextField
        html={richContent ?? (settings.recordType === 'LIST' ? listToHtml(content) : textToHtml(content))}
        label={label}
        placeholder={placeholder}
        style={style}
        onChange={(text, html) => onChange?.(text, html)}
      />
    );
  }

  if (editable && settings.recordType === 'CHECKLIST') {
    return <EditableChecklist content={content} label={label} style={style} onChange={onChange} />;
  }

  if (editable) {
    return (
      <textarea
        className={styles.textarea}
        style={style}
        aria-label={`${label} 내용`}
        placeholder={settings.recordType === 'FREE' ? placeholder : '한 줄에 하나씩 입력해 주세요'}
        maxLength={MAX_CONTENT_LENGTH}
        value={content}
        onChange={(event) => onChange?.(event.target.value, null)}
      />
    );
  }

  // AI 초안은 줄 앞에 "- "를 붙이므로 목록, 체크리스트에서는 떼고 보인다
  const items = toItems(content);
  if (items.length === 0) {
    return (
      <p className={styles.empty} style={style}>
        {placeholder ?? '내용이 없어요.'}
      </p>
    );
  }
  if (isRich && richContent) {
    // 서버가 허용한 태그만 남긴 HTML이다 (minutes-service RichText)
    return <div className={`${styles.text} ${styles.rich}`} style={style} dangerouslySetInnerHTML={{ __html: richContent }} />;
  }
  if (settings.recordType === 'LIST') {
    return (
      // data-list: 아주 작게 줄여 보여 주는 곳(회의 대기 양식 미리보기)이 글머리 점을 직접 그릴 때 찾는 표시
      <ul className={styles.list} style={style} data-list>
        {items.map((line, index) => (
          <li key={index}>{line}</li>
        ))}
      </ul>
    );
  }
  if (settings.recordType === 'CHECKLIST') {
    return <ChecklistView items={items} style={style} />;
  }
  return (
    <p className={styles.text} style={style}>
      {content}
    </p>
  );
}
