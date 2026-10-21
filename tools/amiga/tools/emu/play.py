"""Run a game in the emulated Amiga with scripted input, taking screenshots and save states.

Command line:
    play.py --game=<profile.py> [--from=<state>] [--script="<frame>:<action>,..."] <frames> [--every=100]
            [--shots=build/shots] [--states=build/states] [--quiet]
        Frames in the script count from the start of this run (also when resuming a state). A screenshot is
        taken every --every frames (0 for none) and by `shot` actions; `save=<name>` saves the machine. The
        profile's log messages (sector loads, ...) are printed unless --quiet. See inputscript.py for actions
        and game.py for profiles.
"""
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import kitpath  # noqa: E402,F401
from game import Game, options  # noqa: E402
from inputscript import InputScript  # noqa: E402


def run(m, script, frames, every=100, shots='build/shots', say=print):
    """Run `frames` frames from the machine's current frame, applying the script (already shifted to the
    machine's frame numbers)."""
    t = time.time()
    end = m.frame + frames
    while m.frame < end:
        script.apply(m, m.frame)
        m.run_frames(1)
        if every and m.frame % every == 0:
            os.makedirs(shots, exist_ok=True)
            m.screenshot(os.path.join(shots, '%05d.png' % m.frame))
            say('frame %d pc $%x  %.1fs' % (m.frame, m.reg('pc'), time.time() - t))
    return m


def main(argv):
    args, opts = options(argv)
    if len(args) != 1 or 'game' not in opts:
        print(__doc__)
        return 2
    quiet = 'quiet' in opts
    holder = {}
    log = (lambda s: None) if quiet else (lambda s: print('[%d] %s' % (holder['m'].frame if 'm' in holder else 0, s)))
    m = Game(opts['game']).machine(opts.get('from'), log=log)
    holder['m'] = m
    shots, states = opts.get('shots', 'build/shots'), opts.get('states', 'build/states')
    script = InputScript(opts.get('script', ''), shots, states).shifted(m.frame)
    run(m, script, int(args[0]), int(opts.get('every', 100)), shots, (lambda s: None) if quiet else print)
    print('ran to frame %d, pc $%x' % (m.frame, m.reg('pc')))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
