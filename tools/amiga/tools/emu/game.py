"""A game profile: the one piece of game-specific code the emulator tools need.

A profile is a Python file that knows how to start one game in amiga.Amiga. It defines:

    machine(log=None)          -> an amiga.Amiga running the game from its start (required)
    resume(state, log=None)    -> a machine restored from a save state (optional; default: machine(), then
                                  load_state(state), which is right when machine() sets up traps that the state
                                  does not hold, such as served sector loaders and replaced routines)

A typical machine(): load the bootblock's or loader's code where it would be, start the CPU there with the
registers the bootblock leaves, trap the game's sector loader so it reads straight from the disk image, and
optionally replace slow routines (an unpacker) with Python ones. examples/tiny_game.py is a minimal profile;
local/wreckers/tools/wreckers.py is a full one.

    from game import Game
    g = Game('path/to/profile.py')
    m = g.machine()                 # or g.machine(state='build/states/x.state')
"""
import importlib.util
import os
import sys


class Game:
    def __init__(self, path):
        path = os.path.abspath(path)
        if not os.path.exists(path):
            raise FileNotFoundError('no game profile at %s' % path)
        folder = os.path.dirname(path)
        if folder not in sys.path:
            sys.path.insert(0, folder)              # so a profile can import its own helpers
        spec = importlib.util.spec_from_file_location(os.path.splitext(os.path.basename(path))[0], path)
        self.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.module)
        if not hasattr(self.module, 'machine'):
            raise AttributeError('%s defines no machine(log=None)' % path)
        self.path = path

    def machine(self, state=None, log=None):
        if state is None:
            return self.module.machine(log=log)
        if hasattr(self.module, 'resume'):
            return self.module.resume(state, log=log)
        m = self.module.machine(log=log)
        m.load_state(state)
        return m


def options(argv):
    """(positional args, {name: value}) from a command line of `--name=value` options and arguments."""
    args = [a for a in argv if not a.startswith('--')]
    opts = dict((a[2:].split('=', 1) + [''])[:2] for a in argv if a.startswith('--'))
    return args, opts
