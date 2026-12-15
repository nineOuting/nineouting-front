import { getAccessToken } from '../auth/tokenStore';
import { demoResponse, demoStream, isDemoPath } from '../tutorial/demoApi';

// 서버에 닿지 못했거나 응답 형식이 다를 때 쓰는 코드 (서버 에러 코드와 겹치지 않게 프론트 전용 이름을 쓴다)
export const NETWORK_ERROR = 'NETWORK_ERROR';
const NETWORK_ERROR_MESSAGE = '일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요';

interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
  code?: string;
}

export interface FieldError {
  field: string;
  reason: string;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fieldErrors: FieldError[];

  constructor(code: string, message: string, status: number, fieldErrors: FieldError[] = []) {
    super(message);
    this.code = code;
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export function isApiError(error: unknown, code?: string): error is ApiError {
  return error instanceof ApiError && (code === undefined || error.code === code);
}

/** 서버 메시지는 화면에 그대로 보여 줄 수 있는 한국어다 (docs/coding-conventions.md 4장) */
export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : NETWORK_ERROR_MESSAGE;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

let refreshAccessToken: (() => Promise<void>) | null = null;
let expireSession: (() => void) | null = null;

/** access 토큰이 만료(401)되면 refresh 쿠키로 다시 받고 한 번 더 부른다. auth.ts가 등록한다 (서로 import하지 않도록) */
export function setTokenRefresher(refresher: () => Promise<void>) {
  refreshAccessToken = refresher;
}

/** 다시 받기도 실패하면(로그인 만료) 부른다. auth.ts가 로그아웃시키고 로그인 화면으로 보낸다 */
export function setSessionExpiredHandler(handler: () => void) {
  expireSession = handler;
}

/** 쓰던 중 로그인이 만료됐다: 안내문을 띄우지 않고 로그아웃시켜 로그인 화면으로 보낸다 */
async function refreshOrExpire() {
  try {
    await refreshAccessToken?.();
  } catch (error) {
    if (isApiError(error) && (error.status === 401 || error.status === 403)) {
      expireSession?.();
    }
    throw error;
  }
}

/** user-service 등 백엔드 API 호출. 응답 형식은 { success, data, message, code } (docs/coding-conventions.md 4장) */
export async function request<T = void>(method: Method, path: string, body?: unknown): Promise<T> {
  // QA 147 튜토리얼 데모 회의, 회의록은 서버에 묻지 않고 여기서 답한다
  if (isDemoPath(path)) {
    return demoResponse(method, path) as T;
  }
  try {
    return await send<T>(method, path, body);
  } catch (error) {
    // 회의는 access 토큰 유효 시간(30분)보다 길 수 있다. 인증 API 자체의 401은 다시 부르지 않는다
    const canRetry = isApiError(error) && error.status === 401 && getAccessToken() && !path.startsWith('/api/auth/');
    if (!canRetry || !refreshAccessToken) {
      throw error;
    }
    await refreshOrExpire();
    return send<T>(method, path, body);
  }
}

async function send<T>(method: Method, path: string, body?: unknown) {
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const accessToken = getAccessToken();
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let response: Response;
  let payload: ApiResponse<T>;
  try {
    response = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiError(NETWORK_ERROR, NETWORK_ERROR_MESSAGE, 0);
  }

  if (!response.ok || !payload.success) {
    const fieldErrors = Array.isArray(payload.data) ? (payload.data as FieldError[]) : [];
    throw new ApiError(payload.code ?? NETWORK_ERROR, payload.message || NETWORK_ERROR_MESSAGE, response.status, fieldErrors);
  }
  return payload.data;
}

/** 파일 받기 (회의록 다운로드 등). 실패하면 서버의 JSON 오류를 ApiError로 바꾼다 */
export async function downloadFile(path: string): Promise<{ blob: Blob; fileName: string }> {
  const fetchFile = () => {
    const accessToken = getAccessToken();
    return fetch(path, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      credentials: 'same-origin',
    });
  };
  let response: Response;
  try {
    response = await fetchFile();
    if (response.status === 401 && getAccessToken() && refreshAccessToken) {
      await refreshOrExpire();
      response = await fetchFile();
    }
  } catch {
    throw new ApiError(NETWORK_ERROR, NETWORK_ERROR_MESSAGE, 0);
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as ApiResponse<unknown> | null;
    throw new ApiError(payload?.code ?? NETWORK_ERROR, payload?.message || NETWORK_ERROR_MESSAGE, response.status);
  }
  // Content-Disposition: attachment; filename*=UTF-8''%EB%B0%B0%ED%8F%AC.pdf
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  const plain = /filename="?([^";]+)"?/i.exec(disposition)?.[1];
  return { blob: await response.blob(), fileName: encoded ? decodeURIComponent(encoded) : (plain ?? 'download') };
}

/**
 * 흘려 받는 응답(text/event-stream)을 POST로 연다. 브라우저 EventSource는 POST와 인증 머리글을 못 써서 fetch로 연다.
 * 401이면 request()처럼 토큰을 다시 받고 한 번 더 부른다. 200이 아니면 서버의 JSON 오류를 ApiError로 바꾼다.
 * signal로 끊으면 AbortError를 그대로 던진다
 */
export async function openStream(path: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  // QA 147 튜토리얼 연습 회의는 서버에 묻지 않는다
  if (isDemoPath(path)) {
    return demoStream(path, body);
  }
  const post = () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'text/event-stream' };
    const accessToken = getAccessToken();
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    return fetch(path, { method: 'POST', headers, credentials: 'same-origin', body: JSON.stringify(body), signal });
  };
  let response: Response;
  try {
    response = await post();
    if (response.status === 401 && getAccessToken() && refreshAccessToken) {
      await refreshOrExpire();
      response = await post();
    }
  } catch (error) {
    if (signal?.aborted || isApiError(error)) {
      throw error;
    }
    throw new ApiError(NETWORK_ERROR, NETWORK_ERROR_MESSAGE, 0);
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as ApiResponse<unknown> | null;
    const fieldErrors = Array.isArray(payload?.data) ? (payload.data as FieldError[]) : [];
    throw new ApiError(payload?.code ?? NETWORK_ERROR, payload?.message || NETWORK_ERROR_MESSAGE, response.status, fieldErrors);
  }
  return response;
}

/**
 * 서버가 준 업로드 주소(presigned URL)로 파일을 저장소(S3)에 바로 올린다.
 * 인증 머리글은 붙이지 않는다 (주소 자체에 권한이 들어 있다). Content-Type은 주소를 받을 때 알린 값과 같아야 한다.
 * onProgress를 주면 올린 바이트 수를 알려 준다 (fetch는 올리기 진행률을 주지 않아 XMLHttpRequest를 쓴다)
 */
export function putToStorage(uploadUrl: string, file: Blob, contentType: string,
  onProgress?: (loaded: number, total: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    xhr.setRequestHeader('Content-Type', contentType);
    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          onProgress(event.loaded, event.total);
        }
      };
    }
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new ApiError('UPLOAD_FAILED', '파일을 올리지 못했어요. 다시 시도해 주세요.', xhr.status));
    xhr.onerror = () =>
      reject(new ApiError(NETWORK_ERROR, '파일을 올리지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.', 0));
    xhr.send(file);
  });
}
