#!/usr/bin/env node
// sw.js 캐시 버전과 최근 git 커밋 로그를 읽어 version.json, public/USER_GUIDE.md, public/guide.html의
// 버전 정보·최종 수정일(KST)·변경 이력(Changelog)을 자동 현행화합니다.
// git이 없는 빌드 환경(Vercel 등)에서도 오류 없이 안전하게 기존 Changelog를 유지합니다.

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const SW_PATH = resolve(ROOT, 'sw.js');
const PKG_PATH = resolve(ROOT, 'package.json');
const VERSION_PATH = resolve(ROOT, 'version.json');
const MD_PATH = resolve(ROOT, 'public', 'USER_GUIDE.md');
const HTML_PATH = resolve(ROOT, 'public', 'guide.html');

function readVersionInfo() {
  let cacheName = '';
  let version = '';

  if (existsSync(SW_PATH)) {
    const swText = readFileSync(SW_PATH, 'utf8');
    const m = swText.match(/const\s+CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
    if (m) {
      cacheName = m[1].trim();
      const shortMatch = cacheName.match(/(v\d[\w.-]*)$/i);
      version = shortMatch ? shortMatch[1] : cacheName;
    }
  }

  if (!version && existsSync(PKG_PATH)) {
    try {
      const pkg = JSON.parse(readFileSync(PKG_PATH, 'utf8'));
      if (pkg.version) version = `v${pkg.version}`;
    } catch {}
  }

  if (!version) version = 'v0.0.0';
  if (!cacheName) cacheName = `jjining-office-${version}`;
  return { version, cacheName };
}

function formatKstNow() {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(now);
  const get = type => parts.find(p => p.type === type)?.value || '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')} ${hour}:${get('minute')} KST`;
}

function readGitCommits(limit = 15) {
  try {
    const out = execFileSync(
      'git',
      ['log', '-n', String(limit), '--pretty=format:%h\t%ad\t%s', '--date=short'],
      { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    ).trim();
    if (!out) return null;
    return out
      .split('\n')
      .map(line => {
        const [hash, date, ...rest] = line.split('\t');
        const subject = rest.join('\t').trim();
        return hash && date && subject ? { hash: hash.trim(), date: date.trim(), subject } : null;
      })
      .filter(Boolean);
  } catch {
    return null;
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeMdTable(str) {
  return String(str).replace(/\|/g, '\\|');
}

function replaceBlock(content, startMarker, endMarker, inner) {
  const sIdx = content.indexOf(startMarker);
  const eIdx = content.indexOf(endMarker);
  if (sIdx === -1 || eIdx === -1 || eIdx < sIdx) return content;
  const before = content.slice(0, sIdx + startMarker.length);
  const after = content.slice(eIdx);
  return `${before}\n${inner}\n${after}`;
}

function syncVersionJson({ version, cacheName, updatedAtKst, commits }) {
  let prev = {};
  if (existsSync(VERSION_PATH)) {
    try {
      prev = JSON.parse(readFileSync(VERSION_PATH, 'utf8'));
    } catch {}
  }
  const latestCommit = commits?.[0]
    ? `${commits[0].hash} (${commits[0].date})`
    : (prev.latestCommit || '');
  const payload = {
    version,
    cacheName,
    updatedAtKst,
    latestCommit
  };
  writeFileSync(VERSION_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return payload;
}

function syncMarkdown({ version, cacheName, updatedAtKst, commits }) {
  if (!existsSync(MD_PATH)) return false;
  let md = readFileSync(MD_PATH, 'utf8');

  const metaMd = [
    `- **앱 버전**: \`${version}\` (서비스워커 캐시: \`${cacheName}\`)`,
    `- **최종 수정일**: ${updatedAtKst}`,
    `- **배포 주소**: https://jjining-office.vercel.app`,
    `- **웹 설명서**: https://jjining-office.vercel.app/public/guide.html`
  ].join('\n');

  md = replaceBlock(md, '<!-- GUIDE_META_START -->', '<!-- GUIDE_META_END -->', metaMd);

  if (commits && commits.length) {
    const rows = commits.map(
      c => `| \`${c.hash}\` | ${c.date} | ${escapeMdTable(c.subject)} |`
    );
    const changelogMd = [
      '| 커밋 | 날짜 | 변경 내용 |',
      '|---|---|---|',
      ...rows
    ].join('\n');
    md = replaceBlock(md, '<!-- GUIDE_CHANGELOG_START -->', '<!-- GUIDE_CHANGELOG_END -->', changelogMd);
  }

  writeFileSync(MD_PATH, md, 'utf8');
  return true;
}

function syncHtml({ version, cacheName, updatedAtKst, commits }) {
  if (!existsSync(HTML_PATH)) return false;
  let html = readFileSync(HTML_PATH, 'utf8');

  const metaHtml = [
    `        <span class="meta-pill">버전 <strong>${escapeHtml(version)}</strong></span>`,
    `        <span class="meta-pill">캐시 <code>${escapeHtml(cacheName)}</code></span>`,
    `        <span class="meta-pill">최종 수정일 <strong>${escapeHtml(updatedAtKst)}</strong></span>`
  ].join('\n');

  html = replaceBlock(html, '<!-- GUIDE_META_START -->', '<!-- GUIDE_META_END -->', metaHtml);

  const badgeHtml = escapeHtml(version);
  html = replaceBlock(html, '<!-- GUIDE_VER_START -->', '<!-- GUIDE_VER_END -->', badgeHtml);

  if (commits && commits.length) {
    const rows = commits.map(
      c =>
        `          <tr><td><code>${escapeHtml(c.hash)}</code></td><td>${escapeHtml(c.date)}</td><td>${escapeHtml(c.subject)}</td></tr>`
    );
    const changelogHtml = [
      '        <table class="changelog-table">',
      '          <thead><tr><th>커밋</th><th>날짜</th><th>변경 내용</th></tr></thead>',
      '          <tbody>',
      ...rows,
      '          </tbody>',
      '        </table>'
    ].join('\n');
    html = replaceBlock(html, '<!-- GUIDE_CHANGELOG_START -->', '<!-- GUIDE_CHANGELOG_END -->', changelogHtml);
  }

  writeFileSync(HTML_PATH, html, 'utf8');
  return true;
}

const info = readVersionInfo();
const updatedAtKst = formatKstNow();
const commits = readGitCommits(15);

const versionData = syncVersionJson({ ...info, updatedAtKst, commits });
const mdUpdated = syncMarkdown({ ...info, updatedAtKst, commits });
const htmlUpdated = syncHtml({ ...info, updatedAtKst, commits });

console.log(
  `[guide:sync] version=${versionData.version} cache=${versionData.cacheName} updated="${updatedAtKst}" commits=${commits ? commits.length : 'fallback(kept)'} md=${mdUpdated} html=${htmlUpdated}`
);
