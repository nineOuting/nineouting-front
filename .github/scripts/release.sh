#!/usr/bin/env bash
# 프론트 버전 릴리스 (2026-12-01, SCRUM-473). 백엔드 서비스 release.sh와 같은 규칙
#   dev:  배포하지 않는다 (2026-12-02, SCRUM-476). 빌드마다 <다음 정식 버전>-dev.<순번> 사전 릴리스 (v1.0.0-dev.1, v1.0.0-dev.2 ...)
#         dist를 frontend-dist.tar.gz로 묶어 붙이고 sha256을 본문에 적는다
#   main: 머지마다 정식 버전. 처음 v1.0.0, 그다음 패치 번호만 하나씩
#         다시 빌드하지 않는다. 코드가 똑같은(트리가 같은) dev 사전 릴리스의 빌드 묶음을 sha256 확인 뒤 그대로 붙인다.
#         빌드에 환경 주소가 없어(/api만 씀) 이 묶음을 그대로 서버(S3)에 올린다. main에만 있는 변경이 있으면 짝이 없어 실패한다
#         버전을 작업 출력(version)으로 내보내고, release 작업이 그 버전의 묶음을 배포한다
#
#   bash release.sh dev|main          실제 릴리스 (dev는 dist/가 있어야 한다)
#   DRY_RUN=1 bash release.sh dev     버전만 계산해 출력 (git 태그만 읽음)
set -euo pipefail
mode=${1:?usage: release.sh dev|main}
[[ "$mode" == dev || "$mode" == main ]] || { echo "::error::mode must be dev or main" >&2; exit 1; }
sha=${GITHUB_SHA:-$(git rev-parse HEAD)}
asset=frontend-dist.tar.gz

if [[ -z "${DRY_RUN:-}" ]]; then
  git fetch --quiet --force --tags origin
fi

# 가장 높은 정식 버전 (vX.Y.Z). 없으면 다음 버전은 1.0.0
latest=$(git tag -l 'v*' | grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' | sed 's/^v//' \
  | sort -t. -k1,1n -k2,2n -k3,3n | tail -n 1 || true)
if [[ -z "$latest" ]]; then
  next=1.0.0
else
  IFS=. read -r major minor patch <<< "$latest"
  next="$major.$minor.$((patch + 1))"
fi

# 다시 실행해도(재시도) 같은 커밋에 버전을 또 만들지 않는다
if [[ "$mode" == main ]]; then
  pattern='^v[0-9]+\.[0-9]+\.[0-9]+$'
else
  pattern='^v[0-9]+\.[0-9]+\.[0-9]+-dev\.[0-9]+$'
fi
existing=$(git tag --points-at "$sha" | grep -E "$pattern" | head -n 1 || true)

if [[ -n "$existing" ]]; then
  version=$existing
elif [[ "$mode" == main ]]; then
  version="v$next"
else
  last=$(git tag -l "v$next-dev.*" | grep -E "^v${next//./\\.}-dev\.[0-9]+$" | sed 's/.*-dev\.//' | sort -n | tail -n 1 || true)
  version="v$next-dev.$(( ${last:-0} + 1 ))"
fi

# main과 트리가 같은 dev 사전 릴리스 (가장 최근 것). 없으면 빈 값
find_dev_pair() {
  local tree tag
  tree=$(git rev-parse "$sha^{tree}")
  for tag in $(git tag -l 'v*-dev.*' --sort=-creatordate); do
    if [[ "$(git rev-parse "$tag^{tree}")" == "$tree" ]]; then
      echo "$tag"
      return
    fi
  done
}

if [[ -n "${DRY_RUN:-}" ]]; then
  echo "$version"
  [[ "$mode" == main ]] && echo "dev pair: $(find_dev_pair)"
  exit 0
fi

# main이 이미 이 코드인데 정식 릴리스가 없으면(main이 먼저 머지되어 짝 없이 끝난 경우) main release를 다시 부른다.
# main을 못 받아오면(브랜치가 없는 등) 넘어간다 (2026-12-02, 늦게 끝나는 쪽이 이어서 처리)
call_main_release() {
  local main_sha workflow
  git fetch --quiet --force origin main 2>/dev/null || return 0
  main_sha=$(git rev-parse origin/main)
  if [[ "$(git rev-parse "$main_sha^{tree}")" == "$(git rev-parse "$sha^{tree}")" ]] \
      && ! git tag --points-at "$main_sha" | grep -qE '^v[0-9]+\.[0-9]+\.[0-9]+$'; then
    workflow=${RELEASE_WORKFLOW:-release.yml}
    gh workflow run "$workflow" --ref main
    echo "main release 다시 실행: $workflow (main $main_sha)"
  fi
}

if [[ -n "$existing" ]]; then
  echo "Already released $version at $sha"
  if [[ "$mode" == main ]]; then
    echo "version=$version" >> "${GITHUB_OUTPUT:-/dev/null}"
  else
    call_main_release
  fi
  exit 0
fi

work=$(mktemp -d)
if [[ "$mode" == dev ]]; then
  test -s dist/index.html || { echo "::error::dist/index.html이 없습니다" >&2; exit 1; }
  tar -C dist -czf "$work/$asset" .
  digest="sha256:$(sha256sum "$work/$asset" | cut -d' ' -f1)"
  note=$(printf '## DEV 빌드\n- 빌드 묶음: `%s` (`%s`). 서버에는 main 정식 릴리스 때 이 묶음이 올라간다\n\n' "$asset" "$digest")
  gh release create "$version" "$work/$asset" --target "$sha" --title "$version" --prerelease --latest=false \
    --generate-notes --notes "$note"
else
  # 기다리지 않는다. 짝이 아직 없으면 그냥 끝내고, 같은 코드의 dev release가 끝날 때 main release를 다시 부른다
  dev_tag=$(find_dev_pair)
  if [[ -z "$dev_tag" ]]; then
    msg="main과 코드가 같은 dev 사전 릴리스가 아직 없습니다. dev 빌드가 끝나면 이어서 정식 릴리스와 배포를 합니다 (dev 빌드가 실패했거나 main에만 있는 변경이 있으면 진행되지 않음)"
    echo "::notice::$msg"
    echo "### 정식 릴리스 대기: $msg" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
    exit 0
  fi
  digest=$(gh release view "$dev_tag" --json body -q .body | grep -oE 'sha256:[0-9a-f]{64}' | head -n 1 || true)
  [[ -n "$digest" ]] || { echo "::error::$dev_tag 릴리스 본문에 빌드 묶음 sha256이 없습니다" >&2; exit 1; }
  gh release download "$dev_tag" --pattern "$asset" --dir "$work"
  [[ "sha256:$(sha256sum "$work/$asset" | cut -d' ' -f1)" == "$digest" ]] \
    || { echo "::error::$dev_tag 빌드 묶음의 sha256이 본문과 다릅니다" >&2; exit 1; }
  note=$(printf '## DEV 검증 빌드\n- 같은 코드로 DEV에 배포된 버전: [%s](https://github.com/%s/releases/tag/%s)\n- 빌드 묶음: `%s` (`%s`), 그 파일을 이 릴리스에도 그대로 붙였다\n- 다시 빌드하지 않고 이 묶음을 서버(S3)에 올린다\n\n' \
    "$dev_tag" "${GITHUB_REPOSITORY:?}" "$dev_tag" "$asset" "$digest")
  gh release create "$version" "$work/$asset" --target "$sha" --title "$version" --latest \
    --generate-notes --notes "$note"
fi
echo "Released $version at $sha ($digest)"
{
  echo "### $version"
  echo "- 빌드 묶음: \`$asset\` (\`$digest\`)"
} >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
if [[ "$mode" == main ]]; then
  echo "version=$version" >> "${GITHUB_OUTPUT:-/dev/null}"
else
  call_main_release
fi
