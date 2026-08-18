import { parseArgs } from 'node:util';
import { checkInputs, DEFAULT_EXTENSIONS } from './linkcheck.ts';

type CliOptions = {
  ignorePrefixes: string[];
  extensions: Set<string>;
  help: boolean;
  version: boolean;
  inputs: string[];
};

const HELP = `Usage: mdlinks <file-or-dir>... [options]

Check relative links in Markdown files.

Options:
  --ignore <prefix>   Comma-separated target prefixes to skip. Repeatable.
  --ext <list>        Comma-separated Markdown extensions. Default: .md,.markdown
  --help, -h          Show this help.
  --version, -v       Show the package version.

Exit codes:
  0  no missing links
  1  one or more missing links
  2  usage error
`;

function splitList(values: string[]): string[] {
  return values.flatMap((value) => value.split(',')).map((value) => value.trim()).filter(Boolean);
}

export function parseCliArgs(argv: string[]): CliOptions {
  const parsed = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      ignore: { type: 'string', multiple: true, default: [] },
      ext: { type: 'string', multiple: true, default: [] },
      help: { type: 'boolean', short: 'h', default: false },
      version: { type: 'boolean', short: 'v', default: false },
    },
  });
  const extValues = splitList(parsed.values.ext as string[]);
  const extensions = extValues.length > 0
    ? new Set(extValues.map((value) => (value.startsWith('.') ? value.toLowerCase() : `.${value.toLowerCase()}`)))
    : DEFAULT_EXTENSIONS;
  return {
    ignorePrefixes: splitList(parsed.values.ignore as string[]),
    extensions,
    help: parsed.values.help as boolean,
    version: parsed.values.version as boolean,
    inputs: parsed.positionals,
  };
}

function formatIssue(issue: { file: string; line: number; target: string }): string {
  return `${issue.file}:${issue.line} missing -> ${issue.target}`;
}

export async function main(argv = process.argv.slice(2)): Promise<number> {
  let options: CliOptions;
  try {
    options = parseCliArgs(argv);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`mdlinks: ${message}`);
    return 2;
  }
  if (options.help) {
    console.log(HELP.trimEnd());
    return 0;
  }
  if (options.version) {
    console.log('0.1.0');
    return 0;
  }
  if (options.inputs.length === 0) {
    console.error('mdlinks: give me at least one file or directory');
    console.error('Try --help for usage.');
    return 2;
  }
  try {
    const summary = await checkInputs(options.inputs, {
      ignorePrefixes: options.ignorePrefixes,
      extensions: options.extensions,
    });
    for (const issue of summary.issues) console.log(formatIssue(issue));
    const fileWord = summary.filesScanned === 1 ? 'file' : 'files';
    const linkWord = summary.linksChecked === 1 ? 'link' : 'links';
    const issueWord = summary.issues.length === 1 ? 'issue' : 'issues';
    console.log(`${summary.issues.length} ${issueWord} in ${summary.filesScanned} ${fileWord} (${summary.linksChecked} ${linkWord} checked)`);
    return summary.issues.length === 0 ? 0 : 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`mdlinks: ${message}`);
    return 2;
  }
}

main().then((code) => {
  process.exitCode = code;
});
