# Briefing for helpers reading the original

K240 (Gremlin, Amiga 1994) is being remade on Tenkai (`/Users/tom/devroot/tenkai`, the engine in `lib/`) as a
server-authoritative game: the rules in plain JavaScript classes ticked by a Node server, the page a client. Your job
is to read the original and write down what the remake needs, with the data exported. Start by reading
`notes/program.md`, `notes/BRIEF.md` and `TODO/ACTIVE/02-remake-plan.md` in `examples/k240`.

## The tools

- The listing: `examples/k240/listings/game/*.asm` (40k lines; F_xxxxxx functions with their callers, L_ labels).
  Search it with basemind: `basemind -q code grep "<pattern>" --path-contains k240/listings` (from
  `/Users/tom/devroot/tenkai`), and read spans with the Read tool (offset and limit).
- The program's memory images: `build/image/slow.bin` (code and data from $C089A8) and `build/image/chip.bin` (from
  $14C20). Unpacked files: `build/mgl/` (`tools/mgl.py` made them). The disks' files: `build/disks/1-3/`.
- The original running: `node tools/checks/session.mjs <port>` keeps one emulator alive and takes commands over
  HTTP (`curl -s --data-binary $'run 50\nshot /abs/path.png' http://127.0.0.1:<port>/`). It starts at the power-on:
  play `sh tools/checks/original-commands.sh` into it first (strip the `volume` lines: the session registers the
  disks itself) to reach the first game screen (about 12 s of emulation), the pointer then at (275, 187). Commands:
  `run <frames>`, `mouse <dx> <dy>` (a pixel a count; the session's `move <dx> <dy>` moves in steps of 4 a frame,
  which is what the game reads well), `click [frames]` (left), `button right down|up` (see main.c), `key <code>`,
  `shot <png>`, `palettes <json>`, `peekhex <addr hex> <len hex>`, `dump <addr> <len> <file>`, `watch <lo> <hi>`
  then `accesses`, `history <n>`, `regs`, `runto <addr> <frames>`, `trace <n>`. The commands are in
  `../../tools/amiga/native/a500/main.c` (top comment). Or batch: `original-play.sh <out-dir>` with `MORE=<file>`.
- Python: `../../tools/amiga/.venv/bin/python -I <script>`; the kit's modules in `../../tools/amiga/tools` (gfx/planar.py,
  gfx/ilbm.py, pic.py's png helpers, program/strings.py, amiga.py the Python 68000 machine).
- Look at a PNG with the Read tool.

## Rules you must keep

- A hook blocks cat, grep, sed, head, tail and awk over local files in Bash: use basemind, the Read tool or python.
- Never publish or upload anything; no Artifact pages, no external services. No emoji anywhere.
- Do not commit; leave your files in the working tree (the lead commits). Do not touch other helpers' files.
- Your own emulator only, on the port you were given; stop it (kill the node process) when you finish. Never use
  port 8080. No headless browsers.
- No 68000 addresses or machine terms in ``; they belong in `notes/`. Data is exported by name (JSON keyed by
  the game's names, PNG sheets of palette indices with the palette in JSON), from the disks by a runnable exporter
  in `tools/export/` (Python or Node), so a rerun reproduces it.
- Time-box: aim for completeness on what the remake needs to play the game the same, not for a reading of every
  routine. Write as you go so nothing is lost if you are stopped.
- When you finish, answer with a short summary: what you found, the files you wrote, what is still unknown.
