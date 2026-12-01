import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { TERMS } from './src/constants/terms.ts';

// refresh 토큰 쿠키가 SameSite=Strict라 개발 중에도 API를 같은 주소(/api)로 부르고 api-gateway로 넘긴다
const API_PROXY_TARGET = process.env.API_PROXY_TARGET ?? 'http://localhost:8080';
// 개발 화면(/dev/minutes)에서 ai-service의 회의 상태만 본다. 전사 내용이 없는 status 경로 하나만 연다
const AI_PROXY_TARGET = process.env.AI_PROXY_TARGET ?? 'http://localhost:8000';

/**
 * 랜딩(public/landing.html)은 앱 밖의 HTML이라 terms.ts를 바로 못 쓴다. 같은 본문을 /terms.json으로 내보내
 * 랜딩 하단의 이용약관, 개인정보처리방침 창이 받아 쓰게 한다. 본문은 terms.ts 한 곳에서만 고친다
 */
function termsJson(): Plugin {
  const source = () => JSON.stringify({ service: TERMS.service.sections, privacy: TERMS.privacy.sections });
  return {
    name: 'terms-json',
    configureServer(server) {
      server.middlewares.use('/terms.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(source());
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'terms.json', source: source() });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), termsJson()],
  server: {
    proxy: {
      '/api': { target: API_PROXY_TARGET, changeOrigin: true },
      // 회의방·음성 WebSocket (/ws/meetings/**, /ws/stt/**)
      '/ws': { target: API_PROXY_TARGET, changeOrigin: true, ws: true },
      '^/__ai/meetings/\\d+/status$': {
        target: AI_PROXY_TARGET,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/__ai/, '/internal'),
      },
    },
  },
});
