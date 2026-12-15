import { useCallback, useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { errorMessage } from '../../api/client';
import {
  completeMyTodo,
  getMeetingDetail,
  listCalendarMeetings,
  listMyTodos,
  type MeetingDetailResponse,
  type MyTodo,
} from '../../api/meeting';
import { listWritingMinutes, type WritingMinutes } from '../../api/minutes';
import { getMe } from '../../api/user';
import { listFavorites, listFolders, listMyWorkspaces, setFavorite } from '../../api/workspace';
import { useAppShell } from '../../components/useAppShell';
// 레거시 (2026-11-22, 피그마 프론트에 창 디자인이 없어 막음): 새 워크스페이스 만들기 창
// import Button from '../../components/Button';
// 레거시 (2026-12-03 QA 119, 새 사용자도 달력 있는 홈으로): 넵넵 캐릭터 빈 화면
// import unknownCharacter from '../../assets/characters/unknown.svg';
// import EmptyState from '../../components/EmptyState';
import Button from '../../components/Button';
import Skeleton from '../../components/Skeleton';
import Toast, { type ToastMessage } from '../../components/Toast';
import type { Favorite, WorkspaceSummary } from '../../types/workspace';
import { addDays, startOfWeek, toIsoDate } from '../../utils/calendar';
import { toastFromState } from '../../utils/toastState';
import FavoritesCard from './FavoritesCard';
import HomeCalendar from './HomeCalendar';
import card from './HomeCard.module.css';
import { initTutorial } from '../../tutorial/tutorialStore';
import styles from './HomePage.module.css';
import UpcomingMeetingCard from './UpcomingMeetingCard';
// 새 워크스페이스 만들기 창 (사이드 바 [새 워크스페이스]와 같은 창, 2026-12-03 QA 119 HomeNewUserPage)
import CreateWorkspaceModal from '../workspace/CreateWorkspaceModal';
import MyTodosCard from './MyTodosCard';
import type { FolderOption } from './ProjectFilter';
import WritingMinutesCard from './WritingMinutesCard';
// 초대 화면이 넘긴 초대가 있으면 홈 위에 참여 확인 창 (디자인 InviteAcceptPage_Fix)
import HomeInviteDialog from '../workspace/HomeInviteDialog';

// 캘린더 API는 한 번에 42일까지 받는다. 이번 주 월요일부터 받아 이번 주 회의 수와 곧 다가오는 회의를 찾는다
// 레거시 (2026-12-03 QA 119): 피그마 Character 기본 크기 (새 사용자 홈의 빈 상태)
// const NEW_USER_CHARACTER_SIZE = 160;
const UPCOMING_RANGE_DAYS = 41;
const DAYS_IN_WEEK = 7;
/**
 * 불러오는 동안 회색 자리 크기: 다 불러온 화면의 인사(32), 곧 다가오는 회의 띠(86).
 * 달력·오른쪽 카드 제목 같은 고정 글자는 회색 대신 진짜로 그리고, 카드 목록은 3줄 기준 높이로 잡는다
 */
const SKELETON = {
  greetingWidth: 360,
  greetingHeight: 32,
  upcomingHeight: 86,
};
// 오른쪽 열 카드: 제목과 목록(3줄) 높이. 제목 줄 오른쪽에 버튼이 있는 카드는 버튼 높이만큼 제목 줄이 크다
const PANEL_CARDS = [
  { title: '즐겨찾기', hasHeadButton: true, listHeight: 172 },
  { title: '내 할 일', hasHeadButton: true, listHeight: 196 },
  { title: '작성 중인 회의록', hasHeadButton: false, listHeight: 208 },
];

/** REQ-018~020, 146~153 홈 (nep!nep! 디자인 HomePage) */
export default function HomePage() {
  const [searchParams] = useSearchParams();
  // HomeCalendar가 주간/월간을 주소(?view=month)에 둔다
  const isMonthView = searchParams.get('view') === 'month';
  const [myName, setMyName] = useState('');
  // null이면 아직 불러오는 중
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[] | null>(null);
  // 새 사용자 홈의 [새 워크스페이스 만들기] 창 (2026-12-03 QA 119)
  const [isCreatingWorkspace, setIsCreatingWorkspace] = useState(false);
  const [weekCount, setWeekCount] = useState<number>();
  const [upcoming, setUpcoming] = useState<MeetingDetailResponse | null>();
  const [writing, setWriting] = useState<WritingMinutes[]>([]);
  // 달력 프로젝트 필터와 작성 중인 회의록의 폴더 색에 같이 쓴다
  const [folders, setFolders] = useState<FolderOption[]>([]);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [todos, setTodos] = useState<MyTodo[]>([]);
  const location = useLocation();
  // 회의록 편집에서 저장하고 돌아오면 안내를 띄운다 (QA 134)
  const [toast, setToast] = useState<ToastMessage | null>(() => toastFromState(location.state));
  const closeToast = useCallback(() => setToast(null), []);
  const showError = useCallback((error: unknown) => setToast({ text: errorMessage(error), variant: 'error' }), []);

  // 홈에 보이는 내용을 모두 받은 뒤 한 번에 그린다. 따로 받으면 내 할 일, 곧 다가오는 회의 띠가 뒤늦게 끼어들어
  // 달력과 작성 중인 회의록이 밀린다 (SCRUM-434). 하나가 실패해도 나머지는 그린다
  useEffect(() => {
    let isCurrent = true;
    const monday = startOfWeek(new Date());
    const nextMonday = toIsoDate(addDays(monday, DAYS_IN_WEEK));
    const now = new Date();
    const orEmpty = <T,>(fallback: T) => (error: unknown) => {
      if (isCurrent) {
        showError(error);
      }
      return fallback;
    };

    const load = async () => {
      const [me, mine, meetings, writingItems, favoriteItems, todoItems] = await Promise.all([
        getMe().catch(() => null),
        listMyWorkspaces().catch(orEmpty<WorkspaceSummary[]>([])),
        listCalendarMeetings(toIsoDate(monday), toIsoDate(addDays(monday, UPCOMING_RANGE_DAYS))).catch(orEmpty(null)),
        listWritingMinutes().catch(orEmpty<WritingMinutes[]>([])),
        listFavorites().catch(orEmpty<Favorite[]>([])),
        listMyTodos().catch(orEmpty<MyTodo[]>([])),
      ]);
      const next = meetings?.find((meeting) => meeting.status === 'SCHEDULED' && new Date(meeting.startAt) >= now);
      // 워크스페이스가 여럿이면 같은 이름의 폴더를 구분하도록 워크스페이스 이름을 앞에 붙인다
      const withWorkspaceName = mine.length > 1;
      const [detail, folderLists] = await Promise.all([
        next ? getMeetingDetail(next.meetingId).catch(orEmpty(null)) : null,
        Promise.all(
          mine.map(({ workspaceId, name }) =>
            listFolders(workspaceId)
              .then((items) =>
                items.map((folder) => ({
                  folderId: folder.folderId,
                  label: withWorkspaceName ? `${name} · ${folder.name}` : folder.name,
                  color: folder.color,
                })),
              )
              .catch(() => []),
          ),
        ),
      ]);
      if (!isCurrent) {
        return;
      }
      setMyName(me?.name ?? '');
      // QA 147 이 브라우저에서 방금 가입한 사람이면 환영 모달을 띄운다
      if (me) {
        initTutorial(me.userId, me.email);
      }
      if (meetings) {
        setWeekCount(meetings.filter((meeting) => meeting.startAt < nextMonday).length);
        setUpcoming(detail);
      }
      setWriting(writingItems);
      setFavorites(favoriteItems);
      setTodos(todoItems);
      setFolders(folderLists.flat());
      setWorkspaces(mine);
    };
    void load();
    return () => {
      isCurrent = false;
    };
  }, [showError]);

  const removeFavorite = async (favorite: Favorite) => {
    try {
      await setFavorite(favorite, false);
      setFavorites((prev) => prev.filter((item) => item !== favorite));
    } catch (error) {
      showError(error);
    }
  };

  // REQ-196 고른 할 일을 완료하고 목록에서 뺀다. 실패한 것은 남긴다
  const completeTodos = async (picked: MyTodo[]) => {
    const results = await Promise.allSettled(picked.map((todo) => completeMyTodo(todo.meetingId, todo.itemId)));
    const done = picked.filter((_, index) => results[index].status === 'fulfilled');
    setTodos((prev) => prev.filter((todo) => !done.includes(todo)));
    const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
    if (failed) {
      showError(failed.reason);
    }
  };

  // 공통 틀에 본문 클래스를 알린다. 새 사용자도 같은 홈 배치다 (2026-12-03 QA 119 피그마 HomeNewUserPage 3848:116448)
  const isNewUser = workspaces?.length === 0;
  // 레거시: useAppShell({ className: isNewUser ? styles.page : styles.homeLayout, fitScreen: !isNewUser });
  useAppShell({ className: styles.homeLayout, fitScreen: true });

  // 디자인 HomeLoadingPage. 다 불러온 화면과 같은 배치(왼쪽 인사, 곧 다가오는 회의 띠, 달력 / 오른쪽 열 카드 3개)로 자리를 잡는다
  if (workspaces === null) {
    return (
      <>
        {toast && <Toast message={toast} onClose={closeToast} />}
        <HomeInviteDialog />
        <div className={styles.main} aria-busy="true">
          <Skeleton width={SKELETON.greetingWidth} height={SKELETON.greetingHeight} />
          <Skeleton height={SKELETON.upcomingHeight} />
          <section className={styles.calendarSection}>
            <h2 className={styles.sectionTitle}>{isMonthView ? '이번 달 일정' : '이번 주 일정'}</h2>
            <Skeleton height="auto" className={styles.calendarSkeleton} />
          </section>
        </div>
        <div className={styles.panel} aria-busy="true">
          {PANEL_CARDS.map(({ title, hasHeadButton, listHeight }) => (
            <section key={title} className={`${card.section} ${styles.panelSkeleton}`}>
              <div className={hasHeadButton ? `${card.sectionHead} ${styles.skeletonHeadWithButton}` : card.sectionHead}>
                <h2 className={card.title}>{title}</h2>
              </div>
              <Skeleton height={listHeight} />
            </section>
          ))}
        </div>
      </>
    );
  }

  // 레거시 (2026-12-03 QA 119): 워크스페이스가 없을 때 넵넵 캐릭터 빈 화면. 지금은 아래 홈에 안내 상자를 넣는다
  // if (workspaces.length === 0) {
  //   return (
  //     <>
  //       {toast && <Toast message={toast} onClose={closeToast} />}
  //       <HomeInviteDialog />
  //       <EmptyState
  //         className={styles.newUser}
  //         // 피그마 NewUserHomePage (2317:45716): 아이콘 대신 넵넵 캐릭터 (물음표, 160px)
  //         character={unknownCharacter}
  //         characterSize={NEW_USER_CHARACTER_SIZE}
  //         title="첫 워크스페이스를 만들어 보세요"
  //         description="워크스페이스에서 팀과 프로젝트 폴더, 회의록을 함께 관리해요"
  //         // 레거시 (2026-11-22, 피그마 프론트에 창 디자인이 없어 막음): 새 워크스페이스 만들기 창
  //         // action={
  //         //   <Button variant="primary" size="md" onClick={() => setIsCreatingWorkspace(true)}>
  //         //     새 워크스페이스 만들기
  //         //   </Button>
  //         // }
  //         note="초대를 받았다면 메일 속 링크를 눌러 주세요"
  //       />
  //       {/* 레거시 (2026-11-22, 피그마 프론트에 창 디자인이 없어 막음): 새 워크스페이스 만들기 창
  //       {isCreatingWorkspace && <CreateWorkspaceModal onClose={() => setIsCreatingWorkspace(false)} />}
  //       */}
  //     </>
  //   );
  // }

  // 피그마 Page 8 HomePage_v6: 왼쪽은 인사, 곧 다가오는 회의 띠, 이번 주 일정. 오른쪽 열은 즐겨찾기, 내 할 일, 작성 중인 회의록
  return (
    <>
      {toast && <Toast message={toast} onClose={closeToast} />}
      <HomeInviteDialog />
      <div className={styles.main}>
        {/* REQ-146 와이어프레임 문구, 0개면 MSG-047. 워크스페이스가 없으면 환영 인사 (피그마 HomeNewUserPage) */}
        <h1 className={styles.greeting}>
          {isNewUser
            ? `${myName}님, 넵넵에 오신 걸 환영해요`
            : weekCount
              ? `${myName}님, 이번 주에 회의가 ${weekCount}개 있어요`
              : `${myName}님, 이번 주에 예정된 회의가 없어요`}
        </h1>
        {isNewUser ? (
          // 피그마 NewUserCallout: 곧 다가오는 회의 띠 자리에 첫 워크스페이스 안내
          <section className={styles.newUserCallout} aria-labelledby="new-user-title">
            <div className={styles.newUserTexts}>
              <h2 id="new-user-title" className={styles.newUserTitle}>
                첫 워크스페이스를 만들어 보세요
              </h2>
              <p className={styles.newUserDescription}>
                워크스페이스에서 팀과 프로젝트 폴더, 회의록을 함께 관리해요. 초대를 받았다면 메일 속 링크를 눌러 주세요.
              </p>
            </div>
            <Button size="md" onClick={() => setIsCreatingWorkspace(true)}>
              새 워크스페이스 만들기
            </Button>
          </section>
        ) : (
          <UpcomingMeetingCard meeting={upcoming} />
        )}
        <section className={styles.calendarSection} aria-labelledby="week-schedule-title">
          <h2 id="week-schedule-title" className={styles.sectionTitle}>
            {/* 피그마 HomeMonthViewPage_v6: 월간이면 "이번 달 일정" */}
            {isMonthView ? '이번 달 일정' : '이번 주 일정'}
          </h2>
          <HomeCalendar folders={folders} />
        </section>
      </div>
      <aside className={styles.panel}>
        <FavoritesCard items={favorites} onRemove={removeFavorite} />
        <MyTodosCard items={todos} onComplete={completeTodos} />
        <WritingMinutesCard items={writing} folders={folders} />
      </aside>
      {isCreatingWorkspace && <CreateWorkspaceModal onClose={() => setIsCreatingWorkspace(false)} />}
    </>
  );
}
