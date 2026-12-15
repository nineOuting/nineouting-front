"""Redeploy an existing official artifact only when application code is unchanged."""
import json
import os
from pathlib import Path
import re
import subprocess

def require(ok, message):
    if not ok:
        raise ValueError(message)

def command(*args):
    return subprocess.check_output(args, text=True).strip()

def verify(release, tag, target, current, changed):
    require(re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag) is not None, "Official release tag required")
    require(release['tag_name'] == tag and not release['draft'] and not release['prerelease'], "Published official release required")
    require(release['target_commitish'] == target and re.fullmatch(r"[0-9a-f]{40}", target) is not None, "Release/tag commit mismatch")
    require(current == os.environ['GITHUB_SHA'], "Stale main execution")
    allowed = {'.github/workflows/release.yml', '.github/scripts/verify-release-recovery.py'}
    require(set(changed) <= allowed, "Application changed since release; use a new verified release")
    require(len(re.findall(r"sha256:[0-9a-f]{64}", release.get('body') or '')) == 1, "One artifact checksum required")
    assets = [a for a in release.get('assets', []) if a['name'] == 'frontend-dist.tar.gz']
    require(len(assets) == 1 and assets[0]['size'] > 0, "Published frontend artifact required")

def main():
    require(os.environ['GITHUB_REF'] == 'refs/heads/main', "Main only")
    tag = os.environ['RECOVERY_RELEASE']
    require(re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag) is not None, "Official release tag required")
    repo = os.environ['GITHUB_REPOSITORY']
    release = json.loads(command('gh', 'api', f'repos/{repo}/releases/tags/{tag}'))
    current = json.loads(command('gh', 'api', f'repos/{repo}/branches/main'))['commit']['sha']
    target = command('git', 'rev-parse', tag + '^{commit}')
    changed = command('git', 'diff', '--name-only', target, os.environ['GITHUB_SHA']).splitlines()
    verify(release, tag, target, current, changed)
    with Path(os.environ['GITHUB_OUTPUT']).open('a') as output:
        output.write('version=' + tag + '\n')
    print('Verified existing official release:', tag, target, '(no rebuild or retag)')

if __name__ == '__main__':
    main()
