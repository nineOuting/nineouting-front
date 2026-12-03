import type { ToastMessage } from '../components/Toast';

/** 다른 화면으로 넘어가면서 그 화면에 띄울 안내 (location.state). 예: 회의록 편집에서 저장하고 돌아갈 때 (QA 134) */
export interface ToastState {
  toast?: string;
}

/** location.state에 안내가 있으면 토스트로 바꾼다 */
export function toastFromState(state: unknown): ToastMessage | null {
  const text = (state as ToastState | null)?.toast;
  return typeof text === 'string' && text ? { text, variant: 'info' } : null;
}
