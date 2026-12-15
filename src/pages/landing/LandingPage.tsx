import { useEffect } from 'react';

/**
 * 첫 화면(/) 넵넵 소개. 받은 랜딩 HTML(public/landing.html)로 바로 넘어간다 (로그인했으면 GuestOnly가 홈으로 보낸다).
 * 2026-11-30 예전에는 iframe으로 띄웠는데, iframe 안에서는 Contentsquare가 수집하지 않아 히트맵이 비었다.
 * 랜딩의 전역 CSS와 스크립트는 그 파일 안에만 있어 앱과 섞이지 않는다. 2026-12-15 새 랜딩으로 바꿨다 (이미지, 폰트는 public/landing/).
 * 랜딩 버튼 클릭 이벤트(nn_landing_*)는 landing.html이 직접 GTM에 보낸다 (베타 테스트 G1)
 */
export default function LandingPage() {
  useEffect(() => {
    window.location.replace('/landing.html');
  }, []);

  return null;
}
