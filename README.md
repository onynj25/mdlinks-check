# mdlinks-check

A small TypeScript CLI that checks relative links inside Markdown files. It walks a file or directory, skips fenced code blocks, and prints every missing local target it finds. The tool uses Node 22 built-ins only, so there is nothing to install beyond Node itself.

## Quick start

```sh
node --experimental-strip-types src/cli.ts docs/
```

Check one file and ignore links that start with `http` or `mailto`:

```sh
node --experimental-strip-types src/cli.ts README.md --ignore http,mailto
```

Exit code is `0` when every checked link exists, `1` when issues are found, and `2` for usage errors.

## Flags

| Flag | Value | Default | What it does |
| --- | --- | --- | --- |
| `--ignore` | `http,mailto` | empty | Comma-separated target prefixes to skip. Can be repeated. |
| `--ext` | `.md,.markdown` | `.md,.markdown` | Extensions treated as Markdown when walking a directory. |
| `--help` | none | none | Print usage and exit. |
| `--version` | none | none | Print the package version and exit. |

Positional arguments are files or directories. Directories are walked recursively; `node_modules` and `.git` are skipped.

## Example

Input tree:

```text
docs/
  index.md        -> [guide](guide.md), [missing](missing.md)
  guide.md        -> [home](index.md#top)
```

Command:

```sh
node --experimental-strip-types src/cli.ts docs/
```

Output:

```text
docs/index.md:1 missing -> missing.md
1 issue in 2 files (3 links checked)
```

## How links are checked

Only relative targets are tested. Links with a scheme (`http:`, `mailto:`), root-absolute paths (`/guide`), protocol-relative paths (`//cdn`), and anchors (`#top`) are skipped. A target may include a fragment or query string; the file part is checked. Existing files and directories both count as present.

## Tests

```sh
npm test
```

The tests use `node:test` and temporary directories, so they do not touch the working tree.
