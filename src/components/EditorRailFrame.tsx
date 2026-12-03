import { useEffect, useState, type ReactNode } from 'react';
import editorBar from './EditorTopBar.module.css';
import Sidebar from './Sidebar';
import SidebarRail from './SidebarRail';
import styles from './EditorRailFrame.module.css';

interface EditorRailFrameProps {
  children: ReactNode;
}

/**
 * 편집 화면 왼쪽의 작은 사이드바(SidebarRail). 상단 바 햄버거 대신 쓴다 (회의록 편집 QA 134, 양식 편집 QA 79와 같은 모양).
 * 펼치면 전체 메뉴가 화면 위로 나오고, 바깥이나 Esc로 닫는다. 안의 화면은 남은 너비를 채운다
 */
export default function EditorRailFrame({ children }: EditorRailFrameProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  useEffect(() => {
    if (!isMenuOpen) {
      return undefined;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMenuOpen]);

  return (
    <div className={styles.frame}>
      <aside className={styles.rail}>
        <SidebarRail onExpand={() => setIsMenuOpen(true)} />
      </aside>
      {isMenuOpen && (
        <>
          <div className={editorBar.dim} aria-hidden="true" onClick={() => setIsMenuOpen(false)} />
          <aside className={editorBar.drawer} aria-label="메뉴">
            <Sidebar onCollapse={() => setIsMenuOpen(false)} />
          </aside>
        </>
      )}
      <div className={styles.content}>{children}</div>
    </div>
  );
}
