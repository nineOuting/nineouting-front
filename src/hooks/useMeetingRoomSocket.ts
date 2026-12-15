import { useEffect, useRef } from 'react';
import {
  issueRoomTicket,
  type AgendaBoard,
  type AgendaClassificationMessage,
  type LineAgendaResponse,
  type LiveSummaryResponse,
  type TranscriptLineResponse,
  type TranscriptTerms,
} from '../api/meeting';
import { retryDelay, socketUrl } from '../meeting/socketUrl';

/** 회의방 WebSocket 메시지 (docs/services/meeting-service.md 4.3.2, meeting-service RoomMessage) */
export type RoomMessage =
  | { type: 'transcript' | 'transcriptEdited'; line: TranscriptLineResponse }
  | { type: 'transcriptDeleted'; seq: number; rev: number }
  | { type: 'paused' | 'resumed' | 'finished' }
  // 회의 중 안건·결정할 사항이 바뀌었다. 회의 정보를 다시 받는다 (SCRUM-488)
  | { type: 'agendas' }
  // 회의 중 전체 흐름 요약. 화면은 안건 보드의 안건 요약을 쓰므로 받아도 쓰지 않는다
  | { type: 'liveSummary'; liveSummary: LiveSummaryResponse }
  | { type: 'aiStatus'; available: boolean }
  | { type: 'agendaBoard'; data: AgendaBoard }
  // REQ-089 줄별 자동 분류가 바뀜 / 작성자가 줄의 안건을 고침
  | { type: 'agendaClassification'; data: AgendaClassificationMessage }
  | { type: 'lineAgenda'; data: LineAgendaResponse }
  // 할 일 완료 체크가 바뀜. data = 체크한 할 일 항목 번호 전체
  | { type: 'todoChecks'; data: string[] }
  // QA 152 회의방에 누가 들어오거나 나감. data = 지금 들어와 있는 사용자 번호 전체
  | { type: 'presence'; data: number[] }
  // REQ-191 전사 속 용어 목록이 바뀜. data = ai-service가 보낸 것 그대로 (늘 전체)
  | { type: 'transcriptTerms'; data: TranscriptTerms };

interface RoomSocketHandlers {
  onMessage: (message: RoomMessage) => void;
  /** 끊겼다 다시 붙었을 때. 끊긴 동안 놓친 내용을 API로 다시 받는다 */
  onReconnect: () => void;
}

/**
 * REQ-079, 083~085 회의방 WebSocket. 1회용 입장권을 받아 연결하고, 끊기면 새 입장권으로 다시 붙는다.
 * 회의가 끝나면(finished) 서버가 닫으므로 다시 붙지 않는다.
 */
export function useMeetingRoomSocket(meetingId: number | undefined, handlers: RoomSocketHandlers) {
  const handlersRef = useRef(handlers);

  useEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    if (meetingId === undefined) {
      return undefined;
    }
    let socket: WebSocket | null = null;
    let retryTimer: number | undefined;
    let attempt = 0;
    let isClosed = false;
    let hasConnected = false;

    const scheduleRetry = () => {
      if (!isClosed) {
        retryTimer = window.setTimeout(connect, retryDelay(attempt));
        attempt += 1;
      }
    };

    async function connect() {
      let ticket: string;
      try {
        ticket = await issueRoomTicket(meetingId as number);
      } catch {
        scheduleRetry();
        return;
      }
      if (isClosed) {
        return;
      }
      socket = new WebSocket(socketUrl(`/ws/meetings/${meetingId}`, ticket));
      socket.onopen = () => {
        attempt = 0;
        if (hasConnected) {
          handlersRef.current.onReconnect();
        }
        hasConnected = true;
      };
      socket.onmessage = (event) => {
        const message = JSON.parse(event.data as string) as RoomMessage;
        if (message.type === 'finished') {
          isClosed = true;
        }
        handlersRef.current.onMessage(message);
      };
      socket.onclose = scheduleRetry;
    }

    void connect();
    return () => {
      isClosed = true;
      window.clearTimeout(retryTimer);
      socket?.close();
    };
  }, [meetingId]);
}
