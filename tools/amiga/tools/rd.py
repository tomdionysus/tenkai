# Recursive-descent 68000 disassembler for Amiga programs.
#
#   python tools/rd.py <image.bin> <load address hex> [entry points hex ...] [--code=coverage.txt] [--names=names.txt]
#                      [--split=<dir>]   (write the listing as <dir>/<from>-<to>.asm parts of about 150 KB, cut at
#                                         routine boundaries, so code indexers such as basemind take them)
#
# Follows control flow from the entry points, so code and data stay apart: branches, calls and their
# fall-throughs are followed; jmp/jsr through registers are noted as unresolved. The listing labels every
# branch target (L_xxxx) and subroutine (F_xxxx), shows callers of each subroutine, and prints everything not
# reached as data (hex, with printable runs as strings). Annotations come from tools/names.txt if present:
#   <address hex> <name> [comment...]
import sys, os, re
from capstone import Cs, CS_ARCH_M68K, CS_MODE_M68K_000

def load_names(path):
    names, notes = {}, {}
    if os.path.exists(path):
        for line in open(path):
            line = line.split('#', 1)[0].strip() if line.lstrip().startswith('#') else line.strip()
            if not line:
                continue
            parts = line.split(None, 2)
            a = int(parts[0], 16)
            names[a] = parts[1]
            if len(parts) > 2:
                notes[a] = parts[2]
    return names, notes

BRANCH = re.compile(r'^(b(ra|sr|hi|ls|cc|cs|ne|eq|vc|vs|pl|mi|ge|lt|gt|le|hs|lo)|db\w+)(\.[bwl])?$')

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--'))
    img = open(args[0], 'rb').read()
    base = int(args[1], 16)
    entries = [int(x, 16) for x in args[2:]] or [base]
    # --code=<file>: addresses known to be instructions (from coverage); decoded from, but not labelled
    known = [int(l, 16) for l in open(opts['code'])] if 'code' in opts else []
    end = base + len(img)
    names, notes = load_names(opts['names']) if 'names' in opts else ({}, {})
    entries += [a for a in names if base <= a < end and names[a].startswith('F_')]
    md = Cs(CS_ARCH_M68K, CS_MODE_M68K_000)
    insns = {}
    targets = {}      # address -> set of referring addresses
    calls = set()     # subroutine entry points
    unresolved = []
    data_refs = {}    # absolute addresses referenced as data
    todo = list(entries) + [a for a in known if base <= a < base + len(img)]
    calls.update(entries)
    tables = {}       # table address -> list of targets
    while True:
      while todo:
          a = todo.pop()
          while base <= a < end and a not in insns:
              got = list(md.disasm(img[a - base:a - base + 10], a, count=1))
              if not got:
                  break
              i = got[0]
              insns[a] = i
              m, ops = i.mnemonic, i.op_str
              nxt = a + i.size
              mb = BRANCH.match(m)
              if mb or m in ('jmp', 'jsr'):
                  t = re.search(r'\$([0-9a-f]+)(\.[wl])?$', ops)
                  direct = t and '(' not in ops
                  if not direct:
                      # jsr/jmp $target(pc): capstone prints the resolved address (compiled C calls this way)
                      t = re.fullmatch(r'\$([0-9a-f]+)\(pc\)', ops)
                      direct = bool(t)
                  if direct:
                      tgt = int(t.group(1), 16)
                      targets.setdefault(tgt, set()).add(a)
                      if m.startswith('bsr') or m == 'jsr':
                          calls.add(tgt)
                      todo.append(tgt)
                  else:
                      unresolved.append((a, m, ops))
                  if m.startswith('bra') or m == 'jmp':
                      break
                  a = nxt
                  continue
              for ref in re.findall(r'\$([0-9a-f]{3,})(?:\.[wl])?', ops):
                  v = int(ref, 16)
                  if '#' not in ops.split(',')[0] or not ops.startswith('#'):
                      data_refs.setdefault(v, set()).add(a)
              pc = re.search(r'\$([0-9a-f]+)\(pc\)', ops)
              if pc:
                  data_refs.setdefault(int(pc.group(1), 16), set()).add(a)
              if m in ('rts', 'rte', 'rtr', 'illegal') or m.startswith('dc'):
                  break
              a = nxt
      # Tables of routine addresses: an address code loads with lea, holding longwords that all point at even
      # addresses inside the image. Their targets are new entry points.
      found = False
      for ref, srcs in list(data_refs.items()):
          if ref in tables or not (base <= ref < end) or ref in insns:
              continue
          if not any(insns[x].mnemonic == 'lea.l' for x in srcs if x in insns):
              continue
          t = []
          o = ref
          while o + 4 <= end and o not in insns:
              v = int.from_bytes(img[o - base:o - base + 4], 'big')
              if not (base <= v < end) or v & 1:
                  break
              t.append(v)
              o += 4
          if len(t) >= 2:
              tables[ref] = t
              for v in t:
                  calls.add(v)
                  targets.setdefault(v, set()).add(ref)
                  if v not in insns:
                      todo.append(v)
                      found = True
      if not found:
          break

    callers = {}
    for t, srcs in targets.items():
        callers[t] = srcs
    def label(x):
        if x in names:
            return names[x]
        if x in calls:
            return 'F_%04x' % x
        return 'L_%04x' % x
    import io
    out = io.StringIO() if 'split' in opts else sys.stdout
    a = base
    while a < end:
        if a in insns:
            if a in calls or a in names:
                out.write('\n; ---- %s' % label(a))
                if a in notes:
                    out.write('  ' + notes[a])
                if a in callers:
                    out.write('  (from ' + ' '.join('%04x' % c for c in sorted(callers[a])[:12]) + (' ...' if len(callers[a]) > 12 else '') + ')')
                out.write('\n')
            if a in targets or a in names:
                out.write('%s:\n' % label(a))
            i = insns[a]
            ops = re.sub(r'\$([0-9a-f]+)(?=$|[,)])', lambda mm: label(int(mm.group(1), 16)) if int(mm.group(1), 16) in targets and i.mnemonic not in ('move.l', 'move.w') else mm.group(0), i.op_str) if (BRANCH.match(i.mnemonic) or i.mnemonic in ('jmp', 'jsr')) else i.op_str
            note = ('  ; ' + notes[a]) if a in notes and a not in calls else ''
            out.write('  %06x  %-8s %s%s\n' % (a, i.mnemonic, ops, note))
            a += i.size
        else:
            s = a
            while a < end and a not in insns:
                a += 1
            blob = img[s - base:a - base]
            out.write('\n; data %06x-%06x (%d bytes)%s\n' % (s, a, len(blob), ('  ' + names[s]) if s in names else ''))
            for t in sorted(x for x in tables if s <= x < a):
                out.write(';   table %06x: %s\n' % (t, ' '.join(label(v) for v in tables[t])))
            for o in range(0, len(blob), 16):
                chunk = blob[o:o + 16]
                txt = ''.join(chr(c) if 32 <= c < 127 else '.' for c in chunk)
                out.write('  %06x  %-48s %s\n' % (s + o, chunk.hex(' '), txt))
    if 'split' in opts:
        write_parts(out.getvalue(), opts['split'])
    sys.stderr.write('%d instructions, %d subroutines, %d tables, %d unresolved jumps\n' % (len(insns), len(calls), len(tables), len(unresolved)))
    for u in unresolved:
        sys.stderr.write('  unresolved %06x %s %s\n' % u)

def write_parts(text, folder, limit=150000):
    """Write a listing as parts of about `limit` bytes, cut at routine headers, named by address range."""
    os.makedirs(folder, exist_ok=True)
    for f in os.listdir(folder):
        if f.endswith('.asm'):
            os.remove(os.path.join(folder, f))
    parts, cur, size = [], [], 0
    for line in text.split('\n'):
        if line.startswith('; ---- ') and size > limit:
            parts.append(cur)
            cur, size = [], 0
        cur.append(line)
        size += len(line) + 1
    parts.append(cur)

    def first(p):
        for l in p:
            m = re.match(r'^  ([0-9a-f]{6})  ', l)
            if m:
                return m.group(1)
        return None
    starts = [first(p) for p in parts]
    for i, p in enumerate(parts):
        a = starts[i] or '000000'
        b = starts[i + 1] if i + 1 < len(parts) and starts[i + 1] else 'end'
        open(os.path.join(folder, '%s-%s.asm' % (a, b)), 'w').write('\n'.join(p) + '\n')


main()
