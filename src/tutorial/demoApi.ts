import { peekMe } from '../api/user';

/**
 * QA 147 튜토리얼 데모 데이터. 회의 대기(3단계), 회의록(5단계)은 실제 화면을 그대로 쓰고
 * 이 번호들의 API만 여기서 답한다. 서버에 보내지 않으므로 실제 워크스페이스에는 아무것도 남지 않는다
 */

// 실제 번호와 겹치지 않을 큰 수
export const DEMO_WORKSPACE_ID = 990_000_001;
export const DEMO_FOLDER_ID = 990_000_002;
/** 3단계 회의 대기 안내용 회의 */
export const DEMO_WAITING_MEETING_ID = 990_000_003;
/** 4단계 연습 회의 (넵넵 AI 질문) */
export const DEMO_PRACTICE_MEETING_ID = 990_000_004;
/** 5단계 회의록: 연습 회의가 끝난 회의와 그 회의록 */
export const DEMO_MINUTES_MEETING_ID = 990_000_005;
const DEMO_MINUTES_ID = 990_000_006;
const DEMO_TEMPLATE_ID = 990_000_007;

const DEMO_PEOPLE = [
  { userId: 990_000_101, name: '김민지' },
  { userId: 990_000_102, name: '박서윤' },
  { userId: 990_000_103, name: '이도윤' },
  { userId: 990_000_104, name: '최지호' },
];

const person = (index: number) => ({ ...DEMO_PEOPLE[index], profileImageUrl: null });

function me() {
  const current = peekMe();
  return current
    ? { userId: current.userId, name: current.name, profileImageUrl: current.profileImageUrl ?? null }
    : person(0);
}

/** 데모 화면 주소인지 (튜토리얼을 마치면 데모 화면에 남지 않게). 연습 회의 화면도 데모다 */
export function isDemoScreen(pathname: string) {
  return /\/990000\d{3}(\/|$)/.test(pathname) || pathname === '/tutorial/practice';
}

/** 내일 (지난 날짜의 예정 회의로 보이지 않게) */
function tomorrow() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 오늘 HH:mm */
function todayAt(time: string) {
  const date = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${time}:00`;
}

function daysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date.toISOString().slice(0, 19);
}

/** 피그마 "튜토리얼 회의 만들기 · 03 회의 대기 안내" */
function waitingMeeting() {
  const day = tomorrow();
  return {
    meetingId: DEMO_WAITING_MEETING_ID,
    workspaceId: DEMO_WORKSPACE_ID,
    folderId: DEMO_FOLDER_ID,
    title: '프로덕트 디자인 주간 회의',
    startAt: `${day}T14:00:00`,
    endAt: `${day}T15:00:00`,
    location: '회의실 B',
    status: 'SCHEDULED',
    owner: person(0),
    // 피그마는 작성자 시점 (회의 시작하기가 보인다). 로그인한 사람을 작성자로 둔다
    writer: me(),
    attendees: [me(), ...DEMO_PEOPLE.slice(1).map((_, index) => person(index + 1))],
    agendas: [
      {
        agendaId: 990_000_201,
        position: 0,
        title: '서비스 개선 방향 논의',
        decisionPoints: [{ decisionPointId: 990_000_301, position: 0, text: '1차 개선 과제와 우선순위 확정' }],
        status: 'NOT_STARTED',
        pendingAgendaId: 990_000_401,
        addedDuringMeeting: false,
      },
      {
        agendaId: 990_000_202,
        position: 1,
        title: '핵심 기능 우선순위',
        decisionPoints: [
          { decisionPointId: 990_000_302, position: 0, text: 'MVP에 넣을 기능 3가지 확정' },
          { decisionPointId: 990_000_303, position: 1, text: '출시 일정 기준 정하기' },
        ],
        status: 'NOT_STARTED',
        pendingAgendaId: null,
        addedDuringMeeting: false,
      },
    ],
    previousMeetingId: null,
    startedAt: null,
    finishedAt: null,
    paused: false,
    pausedAt: null,
    pausedSeconds: 0,
    templateId: null,
    templateName: null,
  };
}

function pendingAgendas() {
  return [
    {
      pendingAgendaId: 990_000_401,
      title: '서비스 개선 방향 논의',
      decisionPoints: ['1차 개선 과제와 우선순위 확정'],
      fromMeetingTitle: '프로덕트 디자인 주간 회의',
      carriedAt: daysAgo(4),
      takenMeetingId: DEMO_WAITING_MEETING_ID,
    },
    {
      pendingAgendaId: 990_000_402,
      title: '출시 일정 조율',
      decisionPoints: [],
      fromMeetingTitle: '프로덕트 디자인 주간 회의',
      carriedAt: daysAgo(4),
      takenMeetingId: null,
    },
    {
      pendingAgendaId: 990_000_403,
      title: '예산 및 리소스 검토',
      decisionPoints: [],
      fromMeetingTitle: '프로덕트 디자인 주간 회의',
      carriedAt: daysAgo(11),
      takenMeetingId: null,
    },
  ];
}

function materials() {
  return [
    {
      materialId: 990_000_501,
      fileName: '1차_개선과제_정리.pdf',
      contentType: 'application/pdf',
      size: 2.4 * 1024 * 1024,
      uploadedBy: person(0),
      uploadedAt: daysAgo(1),
      downloadUrl: '',
      searchStatus: 'READY',
    },
    {
      materialId: 990_000_502,
      fileName: '온보딩_이탈_데이터.xlsx',
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: 860 * 1024,
      uploadedBy: person(0),
      uploadedAt: daysAgo(1),
      downloadUrl: '',
      searchStatus: 'READY',
    },
  ];
}

function folderMembers() {
  return DEMO_PEOPLE.map((item, index) => ({
    ...item,
    email: `demo${index + 1}@nepnep.app`,
    profileImageUrl: null,
    owner: index === 0,
    inherited: false,
  }));
}

const PRACTICE_TITLE = '연습 회의 · 넵넵 팀 주간 회의';

function attendees() {
  return [me(), ...DEMO_PEOPLE.slice(1).map((_, index) => person(index + 1))];
}

// 피그마 "튜토리얼 회의록" 02: 안건 세 개
const MINUTES_AGENDAS = [
  { agendaId: 990_000_211, title: '서비스 개선 방향', decision: '개선 우선순위 지표 확정' },
  { agendaId: 990_000_212, title: '핵심 기능 우선순위', decision: '온보딩 개선 범위 정하기' },
  { agendaId: 990_000_213, title: '출시 일정', decision: '출시 목표 주 정하기' },
];

/** 피그마 "튜토리얼 회의록" 01: 연습 회의가 끝난 회의 */
function finishedMeeting() {
  return {
    meetingId: DEMO_MINUTES_MEETING_ID,
    workspaceId: DEMO_WORKSPACE_ID,
    folderId: DEMO_FOLDER_ID,
    title: PRACTICE_TITLE,
    startAt: todayAt('14:00'),
    endAt: todayAt('15:00'),
    location: '회의실 B',
    status: 'FINISHED',
    minutesStatus: 'WRITING',
    owner: me(),
    writer: me(),
    attendees: attendees(),
    agendas: MINUTES_AGENDAS.map(({ agendaId, title, decision }, position) => ({
      agendaId,
      position,
      title,
      decisionPoints: [{ decisionPointId: agendaId + 100, position: 0, text: decision }],
      status: 'DISCUSSED',
      pendingAgendaId: null,
      addedDuringMeeting: false,
    })),
    previousMeetingId: null,
    startedAt: todayAt('14:00'),
    finishedAt: todayAt('14:52'),
    paused: false,
    pausedAt: null,
    pausedSeconds: 0,
    templateId: DEMO_TEMPLATE_ID,
    templateName: '기본 회의록 양식',
  };
}

function minutesTemplate() {
  return {
    templateId: DEMO_TEMPLATE_ID,
    name: '기본 회의록 양식',
    description: '넵넵에서 제공하는 기본 회의록 양식입니다.',
    isDefault: true,
    items: [
      { title: '개요', description: '', settings: { recordType: 'FREE' } },
      {
        title: '안건별 논의',
        description: '',
        settings: {
          recordType: 'TABLE',
          table: { rows: 2, cols: 4, autoWidth: true, align: 'LEFT', border: 'BASIC', headerColor: '#f4f4f4' },
        },
      },
      { title: '결정 사항', description: '', settings: { recordType: 'LIST' } },
      { title: '할 일', description: '', settings: { recordType: 'CHECKLIST' } },
    ],
    layout: {},
    favorite: false,
    updatedAt: daysAgo(30),
    shared: false,
    workspaceId: null,
  };
}

/** 피그마 "튜토리얼 회의록" 02: AI가 양식에 맞춰 채운 초안 */
function demoMinutes() {
  const sections = [
    ['개요', '신규 사용자 온보딩 개선 방향을 정하기 위한 주간 회의입니다.'],
    [
      '안건별 논의',
      [
        'No.\t항목\t내용\t비고',
        '1\t서비스 개선 방향\t신규 유입·기존 이탈 지표 비교\t-',
        '2\t핵심 기능 우선순위\t온보딩 개선 범위 논의\t-',
        '3\t출시 일정\t11월 첫째 주 목표 검토\t-',
      ].join('\n'),
    ],
    ['결정 사항', '워크스페이스 만들기를 홈 화면 안으로 옮긴다.\n온보딩 튜토리얼 영상은 다음 회의에서 정한다.'],
    ['할 일', '홈 화면 온보딩 시안 정리 (박서윤, 12/18)\n리텐션 지표 비교안 작성 (이도윤, 11/04)'],
  ];
  return {
    minutesId: DEMO_MINUTES_ID,
    meetingId: DEMO_MINUTES_MEETING_ID,
    workspaceId: DEMO_WORKSPACE_ID,
    folderId: DEMO_FOLDER_ID,
    title: PRACTICE_TITLE,
    meetingStartAt: todayAt('14:00'),
    location: '회의실 B',
    status: 'WRITING',
    writer: me(),
    attendees: attendees(),
    templateId: DEMO_TEMPLATE_ID,
    version: 1,
    reviewRound: 0,
    sections: sections.map(([title, content], position) => ({
      sectionId: 990_000_601 + position,
      position,
      title,
      content,
      richContent: null,
    })),
    favorite: false,
    important: false,
    confirmedAt: null,
    confirmedByUserId: null,
    draftStatus: 'SUCCEEDED',
    draftError: null,
    richText: true,
    template: minutesTemplate(),
  };
}

// 회의록 오른쪽 전사 기록 (피그마 02)
function minutesTranscripts() {
  return [
    [14 * 60 + 21, '이번에는 신규 사용자 유입을 우선으로 보면 좋을 것 같아요. 특히 온보딩 과정에서 이탈하는 구간을 줄이는 게 중요합니다.'],
    [14 * 60 + 22, '그런데 기존 사용자의 이탈도 같이 봐야 하지 않을까요? 신규 유입만 늘리고 기존 사용자가 빠져나가면 의미가 없을 것 같아요.'],
    [14 * 60 + 23, '좋습니다. 두 지표를 함께 비교해서 우선순위를 정하면 될 것 같아요.'],
  ].map(([seconds, text], index) => ({ seq: index + 1, rev: 1, text, startMs: Number(seconds) * 1000, final: true }));
}

// 회의록 오른쪽 회의 요약본 (피그마 02)
function minutesBoard() {
  const agendas = MINUTES_AGENDAS.map(({ agendaId }, index) => ({
    agendaId,
    status: 'DECIDED',
    summary:
      index === 0
        ? [
            {
              id: 's1',
              text: '신규 사용자 유입을 늘리기 위한 서비스 개선 방향을 논의하고 있습니다. 온보딩 과정의 이탈을 줄이는 방안이 제안되었으며, 기존 사용자 이탈 문제도 함께 고려해야 한다는 의견이 나왔습니다.',
              evidenceSeqs: [1, 2],
            },
          ]
        : [],
    opinions:
      index === 0
        ? [
            { id: 'o1', text: '신규 사용자 유입을 늘리기 위해 온보딩 과정 개선이 필요하다.', kind: 'OPINION', evidenceSeqs: [1] },
            { id: 'o2', text: '기존 사용자 이탈을 줄이기 위한 리텐션 방안도 검토해야 합니다.', kind: 'OPINION', evidenceSeqs: [2] },
          ]
        : [],
    todos: [],
    statusReason: null,
    decisionPoints: [],
  }));
  return {
    meetingId: DEMO_MINUTES_MEETING_ID,
    version: 1,
    currentAgendaId: null,
    board: { version: 1, basedOnSeq: 3, currentAgendaId: null, agendas, offTopic: null, leftover: null },
  };
}

/** 피그마 "튜토리얼 회의록" 04: 공유된 회의록 하나가 모인 아카이브 */
function archiveRow() {
  return {
    minutesId: DEMO_MINUTES_ID,
    meetingId: DEMO_MINUTES_MEETING_ID,
    title: PRACTICE_TITLE,
    meetingStartAt: todayAt('14:00'),
    location: '회의실 B',
    status: 'COMPLETED',
    folderId: DEMO_FOLDER_ID,
    folderName: '기본 폴더',
    attendees: attendees(),
    favorite: false,
    important: false,
  };
}

const DEMO_ID_PATTERN = /\/(990000\d{3})(\/|$|\?)/;

/** 데모 번호를 부르는 API인지 */
export function isDemoPath(path: string) {
  return DEMO_ID_PATTERN.test(path);
}

/** 데모 번호 API의 답. 바꾸는 요청은 아무것도 하지 않고 성공으로 답한다 */
export function demoResponse(method: string, path: string): unknown {
  const url = path.split('?')[0];
  if (method !== 'GET') {
    return url === `/api/meetings/${DEMO_WAITING_MEETING_ID}` ? waitingMeeting() : undefined;
  }
  switch (url) {
    case `/api/meetings/${DEMO_WAITING_MEETING_ID}`:
      return waitingMeeting();
    case `/api/meetings/${DEMO_WAITING_MEETING_ID}/materials`:
      return materials();
    case `/api/folders/${DEMO_FOLDER_ID}`:
      return {
        folderId: DEMO_FOLDER_ID,
        workspaceId: DEMO_WORKSPACE_ID,
        name: '기본 폴더',
        isDefault: true,
        isOwner: false,
        ownerUserId: null,
        color: 0,
      };
    case `/api/folders/${DEMO_FOLDER_ID}/members`:
      return folderMembers();
    case `/api/folders/${DEMO_FOLDER_ID}/pending-agendas`:
      return pendingAgendas();
    case `/api/meetings/${DEMO_PRACTICE_MEETING_ID}/chat`:
      return [];
    case `/api/meetings/${DEMO_MINUTES_MEETING_ID}`:
      return finishedMeeting();
    case `/api/meetings/${DEMO_MINUTES_MEETING_ID}/minutes`:
      return demoMinutes();
    case `/api/meetings/${DEMO_MINUTES_MEETING_ID}/transcripts`:
      return minutesTranscripts();
    case `/api/meetings/${DEMO_MINUTES_MEETING_ID}/agenda-board`:
      return minutesBoard();
    case `/api/meetings/${DEMO_MINUTES_MEETING_ID}/materials`:
      return materials();
    case `/api/workspaces/${DEMO_WORKSPACE_ID}/members`:
      return folderMembers().map(({ owner, ...member }) => ({
        ...member,
        role: owner ? 'OWNER' : 'MEMBER',
        folderAccess: 'ALL',
        joinedAt: daysAgo(30),
      }));
    case `/api/workspaces/${DEMO_WORKSPACE_ID}/folders`:
      return [
        { folderId: DEMO_FOLDER_ID, name: '기본 폴더', isDefault: true, ownerUserId: null, accessible: true, children: [], color: 5, deleted: false },
      ];
    case `/api/workspaces/${DEMO_WORKSPACE_ID}/minutes`:
      return { items: [archiveRow()], page: 0, size: 5, totalCount: 1, hasNext: false };
    case `/api/workspaces/${DEMO_WORKSPACE_ID}/minutes/folder-counts`:
      return [{ folderId: DEMO_FOLDER_ID, minutesCount: 1 }];
    case `/api/workspaces/${DEMO_WORKSPACE_ID}/minutes/locations`:
      return ['회의실 B'];
    case `/api/workspaces/${DEMO_WORKSPACE_ID}/viewed-minutes`:
      return [];
    case `/api/workspaces/${DEMO_WORKSPACE_ID}`:
      return {
        workspaceId: DEMO_WORKSPACE_ID,
        name: '넵넵 팀',
        description: null,
        myRole: 'MEMBER',
        memberCount: DEMO_PEOPLE.length,
        defaultTemplateId: null,
        folderAccessConfigured: true,
      };
    default:
      if (import.meta.env.DEV) {
        console.info('[tutorial demo] 답이 없는 데모 API', method, path);
      }
      return [];
  }
}

// 연습 회의 넵넵 AI 답 (피그마에 답 화면이 없어 연습 회의 대화로 지었다)
const PRACTICE_ANSWERS: Record<string, { text: string; seq: number; time: string; quote: string }> = {
  '방금 5분 요약해 줘': {
    text: '최근 5분 동안 서비스 개선 방향을 논의했어요. 신규 사용자 유입을 우선으로 보고, 온보딩에서 이탈하는 구간을 줄이자는 의견이 모였어요[1]. 우선순위 데이터를 먼저 확인한 뒤 개선 방향을 정하기로 했어요.',
    seq: 6,
    time: '14:25',
    quote: '네, 그럼 신규 사용자 온보딩 개선을 우선 진행하는 방향으로 정리할게요.',
  },
  '지금까지 결정된 거 알려 줘': {
    text: '지금까지 결정된 건 1개예요. 신규 사용자 온보딩 개선은 온보딩 과정의 이탈 구간 개선을 우선 진행하기로 했어요[1]. 출시 일정 조율은 아직 결론이 나지 않았어요.',
    seq: 6,
    time: '14:25',
    quote: '네, 그럼 신규 사용자 온보딩 개선을 우선 진행하는 방향으로 정리할게요.',
  },
};
const STREAM_PIECE = 12;
const STREAM_DELAY_MS = 60;
let demoMessageId = 990_000_900;

/** 연습 회의 넵넵 AI 질문의 흘려 받는 답 (실제 스트림과 같은 delta, done 이벤트) */
export function demoStream(path: string, body: unknown): Response {
  const query = (body as { query?: string } | null)?.query ?? '';
  const found = PRACTICE_ANSWERS[query];
  const now = new Date().toISOString();
  const question = { messageId: ++demoMessageId, role: 'USER', text: query, status: null, basis: null, citations: [], createdAt: now };
  const answer = found
    ? {
        messageId: ++demoMessageId,
        role: 'ASSISTANT',
        text: found.text,
        status: 'answered',
        basis: 'sources',
        citations: [
          {
            ref: 1,
            sourceType: 'live',
            docId: null,
            title: '연습 회의 · 넵넵 팀 주간 회의',
            text: found.quote,
            location: { type: 'time', label: found.time, seq: found.seq },
          },
        ],
        createdAt: now,
      }
    : {
        messageId: ++demoMessageId,
        role: 'ASSISTANT',
        text: '연습 회의에서는 추천 질문에만 답할 수 있어요.',
        status: 'answered',
        basis: 'general',
        citations: [],
        createdAt: now,
      };
  const encoder = new TextEncoder();
  const pieces: string[] = [];
  for (let start = 0; start < answer.text.length; start += STREAM_PIECE) {
    pieces.push(answer.text.slice(start, start + STREAM_PIECE));
  }
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const piece of pieces) {
        await new Promise((resolve) => window.setTimeout(resolve, STREAM_DELAY_MS));
        controller.enqueue(encoder.encode(`event: delta\ndata: ${JSON.stringify({ text: piece })}\n\n`));
      }
      const done = { status: 'answered', errorCode: null, question, answer };
      controller.enqueue(encoder.encode(`event: done\ndata: ${JSON.stringify(done)}\n\n`));
      controller.close();
    },
  });
  if (import.meta.env.DEV && !path.includes(String(DEMO_PRACTICE_MEETING_ID))) {
    console.info('[tutorial demo] 답이 없는 데모 스트림', path);
  }
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } });
}
