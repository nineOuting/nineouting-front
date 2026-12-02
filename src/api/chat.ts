import { openStream, request } from './client';

// REQ-185, 186 회의 중 챗봇 (meeting-service, docs/services/rag-chatbot.md 4장)

export type ChatBasis = 'sources' | 'general' | 'mixed';

export interface ChatCitation {
  /** 답 속 [n] 번호 */
  ref: number;
  /** minutes(지난 회의록) / upload(사전 자료) / live(진행 중 회의) */
  sourceType: 'minutes' | 'upload' | 'live';
  docId: number | null;
  title: string;
  text: string;
  /** label은 화면에 그대로 보여 주는 위치 글 (예: "결정 사항", "3쪽") */
  location: {
    type: string;
    label: string;
    /** 진행 중 회의 발언 (type time) */
    seq?: number;
    /** 진행 중 회의 안건의 요약·의견 등 (type agenda)의 근거 발언 */
    evidenceSeqs?: number[];
  };
}

export interface ChatMessage {
  messageId: number;
  role: 'USER' | 'ASSISTANT';
  /** 답에는 [n], [일반] 표시가 그대로 들어 있다 */
  text: string;
  status: 'answered' | 'no_result' | null;
  basis: ChatBasis | null;
  citations: ChatCitation[];
  createdAt: string;
}

export interface ChatAnswer {
  status: 'answered' | 'no_result' | 'failed';
  errorCode: string | null;
  /** failed면 저장하지 않아 null */
  question: ChatMessage | null;
  answer: ChatMessage | null;
}

/** 내 대화 (오래된 것부터, 다른 참석자에게 보이지 않는다) */
export function getChat(meetingId: number) {
  return request<ChatMessage[]>('GET', `/api/meetings/${meetingId}/chat`);
}

/** 질문 하나. 답이 나올 때까지 최대 60초 걸린다 */
export function askChat(meetingId: number, query: string) {
  return request<ChatAnswer>('POST', `/api/meetings/${meetingId}/chat`, { query });
}

// done 없이 끊기면 실패로 본다 (ai-service docs/api/rag-chat-stream-contract.md 7.1)
const DISCONNECTED: ChatAnswer = { status: 'failed', errorCode: 'unavailable', question: null, answer: null };

/** SSE 이벤트 한 덩어리(빈 줄 앞까지)를 이름과 data로. 콜론 뒤 공백은 있어도 없어도 된다. ":"로 시작하는 줄(:ping)은 무시한다 */
function parseEvent(block: string) {
  let name = 'message';
  const data: string[] = [];
  for (const line of block.split('\n')) {
    if (line === '' || line.startsWith(':')) {
      continue;
    }
    const colon = line.indexOf(':');
    const field = colon < 0 ? line : line.slice(0, colon);
    let value = colon < 0 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) {
      value = value.slice(1);
    }
    if (field === 'event') {
      name = value;
    } else if (field === 'data') {
      data.push(value);
    }
  }
  return { name, data: data.join('\n') };
}

/**
 * 질문 하나를 흘려 받는다 (SCRUM-472, 명세 7.1). 답 조각(delta)마다 onDelta를 부르고, 마지막 done을 돌려준다.
 * done은 askChat의 결과와 같은 모양이며, 저장한 대화와 상태는 늘 done을 기준으로 한다.
 * 입력 오류, 참석자 아님, 진행 중 아님은 스트림을 열기 전에 ApiError로 던진다. signal로 끊으면 AbortError를 던진다
 */
export async function askChatStream(
  meetingId: number,
  query: string,
  { onDelta, signal }: { onDelta: (text: string) => void; signal?: AbortSignal },
): Promise<ChatAnswer> {
  const response = await openStream(`/api/meetings/${meetingId}/chat/stream`, { query }, signal);
  if (!response.body) {
    return DISCONNECTED;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  // 한 번 읽은 덩어리가 이벤트 경계와 맞지 않을 수 있어 빈 줄이 나올 때까지 모은다.
  // 줄 끝 \r\n, \r도 \n으로 맞춘다. 덩어리 끝의 \r은 다음 \n과 짝일 수 있어 다음 덩어리까지 미룬다
  let raw = '';
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      raw += decoder.decode(value, { stream: !done });
      const cut = !done && raw.endsWith('\r') ? raw.length - 1 : raw.length;
      buffer += raw.slice(0, cut).replace(/\r\n?/g, '\n');
      raw = raw.slice(cut);

      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const event = parseEvent(buffer.slice(0, end));
        buffer = buffer.slice(end + 2);
        if (event.name === 'delta') {
          // 보여 주기만 하는 조각이라 모양이 틀리면 건너뛴다 (기준은 done)
          const text = parseJson<{ text?: unknown }>(event.data)?.text;
          if (typeof text === 'string') {
            onDelta(text);
          }
        } else if (event.name === 'done') {
          return parseJson<ChatAnswer>(event.data) ?? DISCONNECTED;
        }
        // 모르는 이벤트 이름은 무시한다
      }
      if (done) {
        return DISCONNECTED;
      }
    }
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    // 중간에 끊기면 실패로 본다
    return DISCONNECTED;
  } finally {
    // done을 받았거나 실패로 끝내도 연결을 닫는다 (서버가 AI 호출을 멈춘다)
    void reader.cancel().catch(() => undefined);
  }
}

function parseJson<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
