# Plays the part of the system that turns the computer off or puts it to sleep (logind), for last-real.sh. It says what's coming
# when /tmp/say has it ("Shutdown true", "Sleep false", ...), and /tmp/lock is there while Nebulux OS holds its delay lock.
import dbus, dbus.service, dbus.mainloop.glib, os
from gi.repository import GLib
dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
I = "org.freedesktop.login1.Manager"
class Manager(dbus.service.Object):
    @dbus.service.signal(I, signature="b")
    def PrepareForShutdown(self, on): pass
    @dbus.service.signal(I, signature="b")
    def PrepareForSleep(self, on): pass
    @dbus.service.method(I, in_signature="ssss", out_signature="h")
    def Inhibit(self, what, who, why, mode):
        r, w = os.pipe(); print("lock:", what, "|", who, "|", mode, flush=True); own = who == "Nebulux OS"
        if own: open("/tmp/lock", "w").write(str(what) + " " + str(mode))
        GLib.io_add_watch(r, GLib.IO_HUP, self.gone, own); fd = dbus.types.UnixFd(w); os.close(w); return fd
    def gone(self, fd, cond, own):
        os.close(fd); print("let go" if own else "another program let go", flush=True)
        if not own: return False
        try: os.unlink("/tmp/lock")
        except OSError: pass
        return False
bus = dbus.bus.BusConnection(os.environ["DBUS_SYSTEM_BUS_ADDRESS"]); name = dbus.service.BusName("org.freedesktop.login1", bus); m = Manager(bus, "/org/freedesktop/login1")
def look():
    try: t = open("/tmp/say").read().split(); os.unlink("/tmp/say")
    except OSError: return True
    if len(t) == 2: getattr(m, "PrepareFor" + t[0])(t[1] == "true"); print("said:", *t, flush=True)
    return True
GLib.timeout_add(20, look); print("logind is played", flush=True); GLib.MainLoop().run()
