import { useEffect, useState } from 'react';
import styles from './TooltipLayer.module.css';

const SHOW_DELAY_MS = 500;
const GAP_PX = 6;

interface Tip {
  text: string;
  left: number;
  top: number;
  /** 버튼 위에 화살표와 함께 띄운다 (data-tooltip-side="top", 디자인 Tooltip · top) */
  isAbove: boolean;
}

/** 아이콘만 있는 버튼인지: 보이는 글자 없이 aria-label만 있다 */
function iconButtonOf(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) {
    return null;
  }
  const element = target.closest<HTMLElement>('button[aria-label], a[aria-label], [role="button"][aria-label]');
  if (!element || element.textContent?.trim()) {
    return null;
  }
  return element;
}

/**
 * REQ-181 툴팁: 아이콘만 있는 버튼에 마우스를 올리면 0.5초 뒤 버튼 이름(aria-label)을 보여 준다.
 * 화면마다 따로 붙이지 않고 앱에 하나만 둔다
 */
export default function TooltipLayer() {
  const [tip, setTip] = useState<Tip | null>(null);

  useEffect(() => {
    let timerId: number | undefined;
    let current: HTMLElement | null = null;

    const hide = () => {
      window.clearTimeout(timerId);
      current = null;
      setTip(null);
    };
    const handleOver = (event: MouseEvent) => {
      // 버튼을 누른 채 끄는 동안에는 띄우지 않는다 (양식 섹션 손잡이)
      const element = event.buttons ? null : iconButtonOf(event.target);
      if (element === current) {
        return;
      }
      hide();
      if (!element) {
        return;
      }
      current = element;
      timerId = window.setTimeout(() => {
        const rect = element.getBoundingClientRect();
        const isAbove = element.dataset.tooltipSide === 'top';
        setTip({
          text: element.getAttribute('aria-label') ?? '',
          left: rect.left + rect.width / 2,
          top: isAbove ? rect.top - GAP_PX : rect.bottom + GAP_PX,
          isAbove,
        });
      }, SHOW_DELAY_MS);
    };

    document.addEventListener('mouseover', handleOver);
    // 손잡이처럼 누를 때 기본 동작을 막아 mousedown이 오지 않아도 닫히게 pointerdown으로 듣는다
    document.addEventListener('pointerdown', hide);
    window.addEventListener('scroll', hide, true);
    return () => {
      hide();
      document.removeEventListener('mouseover', handleOver);
      document.removeEventListener('pointerdown', hide);
      window.removeEventListener('scroll', hide, true);
    };
  }, []);

  if (!tip?.text) {
    return null;
  }
  return (
    <span role="tooltip" className={tip.isAbove ? styles.tooltipAbove : styles.tooltip} style={{ left: tip.left, top: tip.top }}>
      {tip.text}
    </span>
  );
}
