import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';

export type LinkHit = {
  line: number;
  target: string;
};

export type LinkIssue = {
  file: string;
  line: number;
  target: string;
  reason: 'missing';
};

export type FileResult = {
  file: string;
  links: number;
  checked: number;
  issues: LinkIssue[];
};

export type CheckSummary = {
  filesScanned: number;
  linksChecked: number;
  issues: LinkIssue[];
};

export type CheckOptions = {
  ignorePrefixes: string[];
  extensions: Set<string>;
};

export const DEFAULT_EXTENSIONS = new Set(['.md', '.markdown']);

const LINK_PATTERN = /!?\[[^\]]*\]\(([^)]+)\)/g;

export function extractLinkTargets(line: string): string[] {
  const targets: string[] = [];
  LINK_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = LINK_PATTERN.exec(line)) !== null) {
    const raw = match[1].trim();
    if (!raw) continue;
    const close = raw.indexOf('>');
    const target = raw.startsWith('<')
      ? raw.slice(1, close > 0 ? close : raw.length)
      : raw.split(/\s+/)[0];
    if (target) targets.push(target);
  }
  return targets;
}

export function scanMarkdown(text: string): LinkHit[] {
  const hits: LinkHit[] = [];
  let inFence = false;
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trim();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    for (const target of extractLinkTargets(line)) {
      hits.push({ line: index + 1, target });
    }
  }
  return hits;
}

export function shouldSkipTarget(target: string, ignorePrefixes: string[] = []): boolean {
  const value = target.trim();
  if (!value) return true;
  if (value.startsWith('#') || value.startsWith('/') || value.startsWith('~')) return true;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value)?.[1]?.toLowerCase();
  if (scheme) return true;
  const lower = value.toLowerCase();
  return ignorePrefixes.some((prefix) => prefix.length > 0 && lower.startsWith(prefix.toLowerCase()));
}

function cleanTarget(target: string): string {
  let value = target.trim();
  if (value.startsWith('<') && value.endsWith('>')) value = value.slice(1, -1);
  const hash = value.indexOf('#');
  if (hash >= 0) value = value.slice(0, hash);
  const query = value.indexOf('?');
  if (query >= 0) value = value.slice(0, query);
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

async function checkLink(file: string, target: string): Promise<LinkIssue | null> {
  const cleaned = cleanTarget(target);
  if (!cleaned) return null;
  const resolved = resolve(dirname(resolve(file)), cleaned);
  try {
    await stat(resolved);
    return null;
  } catch {
    return { file, line: 0, target, reason: 'missing' };
  }
}

export async function checkMarkdownFile(file: string, options: CheckOptions): Promise<FileResult> {
  const text = await readFile(file, 'utf8');
  const hits = scanMarkdown(text);
  const issues: LinkIssue[] = [];
  let checked = 0;
  for (const hit of hits) {
    if (shouldSkipTarget(hit.target, options.ignorePrefixes)) continue;
    checked += 1;
    const issue = await checkLink(file, hit.target);
    if (issue) issues.push({ ...issue, line: hit.line });
  }
  return { file, links: hits.length, checked, issues };
}

export async function collectMarkdownFiles(inputs: string[], extensions: Set<string>): Promise<string[]> {
  const files = new Set<string>();
  async function walk(path: string): Promise<void> {
    const info = await stat(path);
    if (info.isDirectory()) {
      const entries = await readdir(path, { withFileTypes: true });
      for (const entry of entries) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        await walk(join(path, entry.name));
      }
      return;
    }
    if (extensions.has(extname(path).toLowerCase())) {
      files.add(resolve(path));
    }
  }
  for (const input of inputs) {
    await walk(input);
  }
  return [...files].sort();
}

export async function checkInputs(inputs: string[], options: CheckOptions): Promise<CheckSummary> {
  const files = await collectMarkdownFiles(inputs, options.extensions);
  const results: FileResult[] = [];
  for (const file of files) {
    results.push(await checkMarkdownFile(file, options));
  }
  return {
    filesScanned: files.length,
    linksChecked: results.reduce((total, result) => total + result.checked, 0),
    issues: results.flatMap((result) => result.issues),
  };
}
