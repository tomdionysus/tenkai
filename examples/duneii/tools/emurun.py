"""Runs the original Dune II under the kit's AmigaOS shim: the DuneII program from disk 1, its files served from
the five extracted disks (build/disks/1..5) as the volumes DuneII_1: to DuneII_5:.

    emurun.py [frames] [--shot=<png>]      run, print the calls the shim did not answer, save a screenshot
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
sys.path.insert(0, os.path.join(ROOT, '..', '..', 'tools', 'amiga', 'tools'))
sys.path.insert(0, os.path.join(ROOT, '..', '..', 'tools', 'amiga', 'tools', 'emu'))
import kitpath  # noqa
from amiga import Amiga  # noqa
from amigaos import AmigaOS  # noqa


class DuneMachine:
    """The machine with the shim and the disks, ready to run the game."""

    def __init__(self, log=print):
        self.m = Amiga(log=log)
        disks = os.path.join(ROOT, 'build', 'disks')
        save = os.path.join(ROOT, 'build', 'save')
        os.makedirs(save, exist_ok=True)
        vols = {'DuneII_%d' % i: os.path.join(disks, str(i)) for i in range(1, 6)}
        vols['DuneII_SAVE'] = save
        self.os = AmigaOS(self.m, volumes=vols, log=log, cwd=[os.path.join(disks, str(i)) for i in range(1, 6)])

    def start(self, language='1'):
        self.os.console.typed += (language + '\n').encode()
        return self.os.run_program(os.path.join(ROOT, 'build', 'disks', '1', 'DuneII'))


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
    d = DuneMachine()
    d.start()
    d.os.run(int(args[0]) if args else 100)
    print(d.os.report())
    print('pc $%x frame %d' % (d.m.reg('pc'), d.os.frame))
    if 'shot' in opts:
        d.m.screenshot(opts['shot'])


if __name__ == '__main__':
    main()
