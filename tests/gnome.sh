#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export XDG_DATA_HOME=$tmp/share XDG_CONFIG_HOME=$tmp/config XDG_CACHE_HOME=$tmp/cache XDG_RUNTIME_DIR=$tmp/run HOME=$tmp
unset WAYLAND_DISPLAY DISPLAY SESSION_MANAGER
export uuid=$(python3 -c 'import json; print(json.load(open("extension/metadata.json"))["uuid"])')
dir=$XDG_DATA_HOME/gnome-shell/extensions/$uuid
mkdir -p "$dir" "$XDG_RUNTIME_DIR"
chmod 700 "$XDG_RUNTIME_DIR"
unzip -qo "$uuid.shell-extension.zip" -d "$dir"
glib-compile-schemas --strict "$dir/schemas"
cat >>"$dir/extension.js" <<'JS'
const original = FocusInk.prototype.enable;
FocusInk.prototype.enable = function () {
    original.call(this);
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1800, () => { Main.overview.hide(); return GLib.SOURCE_REMOVE; });
    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 3000, () => {
        (async () => {
            const wait = () => new Promise(resolve => GLib.timeout_add(
                GLib.PRIORITY_DEFAULT, 250, () => { resolve(); return GLib.SOURCE_REMOVE; }));
            const seat = global.stage.context.get_backend().get_default_seat();
            const kb = seat.create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
            const mouse = seat.create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
            const now = () => GLib.get_monotonic_time();
            const press = async (...keys) => {
                await wait();
                for (const k of keys)
                    kb.notify_keyval(now(), k, Clutter.KeyState.PRESSED);
                await wait();
                for (const k of keys.reverse())
                    kb.notify_keyval(now(), k, Clutter.KeyState.RELEASED);
                await wait();
            };
            const shortcut = k => press(Clutter.KEY_Control_L, Clutter.KEY_Alt_L, k);
            const m = Main.layoutManager.monitors[1];
            for (let i = 0; i < 12; i++) {
                Main.overview.hide();
                await wait();
                const [x,y] = global.get_pointer();
                if (x >= m.x && y >= m.y && Main.actionMode === Shell.ActionMode.NORMAL)
                    break;
                mouse.notify_relative_motion(now(), m.x + 150 - x, m.y + 250 - y);
                await wait();
            }
            console.log('TEST pointer', global.get_pointer().join(), Main.actionMode, m.x);
            if (global.get_pointer()[0] < m.x) throw Error('pointer placement failed');
            await shortcut(Clutter.KEY_z);
            if (!this.root?.mapped || this.root.x !== m.x || this.view.scale !== 2)
                throw Error("zoom failed on second monitor " + Main.actionMode + " " + this.root?.x);
            await shortcut(Clutter.KEY_equal);
            if (this.view.scale !== 2.5) throw Error('zoom shortcut failed');
            await shortcut(Clutter.KEY_d);
            if (!this.pen) throw Error('draw shortcut failed');
            if (!this.swatch.visible || !this.status.text.includes('Red') || !this.status.text.includes('Esc'))
                throw Error('frozen pen status missing');
            mouse.notify_button(now(), 1, Clutter.ButtonState.PRESSED);
            await wait();
            mouse.notify_relative_motion(now(), 100, 100);
            await wait();
            mouse.notify_button(now(), 1, Clutter.ButtonState.RELEASED);
            await wait();
            if (!(this.strokes[0]?.points.length > 1)) throw Error('drawing failed');
            await press(Clutter.KEY_Escape);
            if (this.root || this.grab) throw Error('exit failed');
            const a = Main.layoutManager.primaryMonitor;
            const marker = (x, y) => {
                const actor = new St.Widget({x, y, width: 40, height: 40,
                    style: 'background-color: #ff0000;'});
                Main.uiGroup.add_child(actor);
                return actor;
            };
            const first = marker(a.x + a.width / 2 + 80, a.y + a.height / 2 - 20);
            const second = marker(m.x + 250, m.y + 250);
            const pixel = async (x, y) => {
                const [c] = await new Shell.Screenshot().pick_color(x, y);
                return [c.red, c.green, c.blue].join();
            };
            await wait();
            const other = await pixel(second.x + 10, second.y + 10);
            const sample = () => pixel(first.x + 120, first.y + 20);
            const before = await sample();
            const manager = global.backend.get_monitor_manager();
            const connector = manager.get_monitors().map(o => o.get_connector())
                .find(c => manager.get_monitor_for_connector(c) === a.index);
            // Virtual input bypasses libinput. Inspect the native mapping that
            // Mutter applies to physical touch-down and motion events.
            const previous = seat.list_devices();
            const touchscreen = seat.create_virtual_device(Clutter.InputDeviceType.TOUCHSCREEN_DEVICE);
            await wait();
            const device = seat.list_devices().find(d => !previous.includes(d) &&
                d.get_device_type() === Clutter.InputDeviceType.TOUCHSCREEN_DEVICE);
            const base = device.device_matrix;
            base.init_from_2d(a.width / global.stage.width, 0, 0, a.height / global.stage.height,
                a.x / global.stage.width, a.y / global.stage.height);
            device.device_matrix = base;
            this.settings.set_boolean('touch-pad', true);
            this.settings.set_string('live-monitor', connector);
            await shortcut(Clutter.KEY_v);
            if (!this.live || this.grab || this.root.reactive || this.root.x !== a.x)
                throw Error('live zoom on fixed display failed');
            const checkTouch = scale => {
                const [,xx,,,yy,tx,ty] = device.device_matrix.to_2d();
                const mappedX = (xx * .75 + tx) * global.stage.width;
                const mappedY = (yy * .25 + ty) * global.stage.height;
                if (Math.abs(mappedX - a.x - a.width * (.5 + .25 / scale)) > .01 ||
                    Math.abs(mappedY - a.y - a.height * (.5 - .25 / scale)) > .01)
                    throw Error('incorrect touchscreen transform');
            };
            checkTouch(2);
            const after = await sample();
            console.log('TEST pixels', before, after, other);
            if (before === after || after !== other)
                throw Error('live image not magnified');
            first.style = 'background-color: #00ff00;';
            await wait();
            if (await sample() === after || await pixel(second.x + 10, second.y + 10) !== other)
                throw Error('live refresh or monitor isolation failed');
            await shortcut(Clutter.KEY_minus);
            checkTouch(1.6);
            if (this.view.scale !== 1.6) throw Error('live zoom out failed');
            const pressPad = async (dx, dy, hold) => {
                const {face} = this.pad.keys.find(k => k.dx === dx && k.dy === dy);
                const [u, v] = this.view.point(face.x + face.width / 2, face.y + face.height / 2);
                touchscreen.notify_touch_down(now(), 0, a.x + u, a.y + v);
                await wait();
                if (!this.pad.active) throw Error('touch missed pad');
                const step = this.view.x;
                if (hold) {
                    await wait();
                    if (this.view.x >= step) throw Error('hold did not pan');
                }
                touchscreen.notify_touch_up(now(), 0);
                await wait();
                if (this.pad?.active) throw Error('pad stuck');
            };
            if (this.pad.keys.some(k => !k.face.accessible_name || k.face.accessible_name.length < 3))
                throw Error('missing accessible names');
            const oldX = this.view.x;
            await pressPad(1, 0, true);
            if (this.view.x >= oldX) throw Error('pan reverted');
            await pressPad(0, 0, false);
            if (this.pad.x >= a.width / 2) throw Error('pad did not switch sides');
            const dragHandle = async (x, y) => {
                const {pad, view} = this;
                const from = (u, v) => {
                    const [sx, sy] = view.point(u, v);
                    return [a.x + sx, a.y + sy];
                };
                const {face} = pad.keys.find(k => !k.dx && !k.dy);
                const [vx, vy] = [view.x, view.y];
                touchscreen.notify_touch_down(now(), 0, ...from(face.x + 20, face.y + 25));
                await wait();
                touchscreen.notify_touch_motion(now(), 0, ...from(x, y));
                await wait();
                touchscreen.notify_touch_up(now(), 0);
                await wait();
                if (pad.active || view.x !== vx || view.y !== vy)
                    throw Error('drag affected zoom or left a stuck contact');
            };
            await dragHandle(520, 325);
            if (Math.abs(this.pad.x - 500) > 1 || Math.abs(this.pad.y - 300) > 1)
                throw Error('drag missed destination ' + this.pad.x + ',' + this.pad.y);
            const oldY = this.view.y;
            await pressPad(0, -1, false);
            if (this.view.y >= 0 || this.view.y <= oldY) throw Error('vertical tap failed');
            await dragHandle(a.width - 1, 1);
            if (this.pad.keys.some(({face}) => face.x < 0 || face.y < 0 ||
                face.x + face.width > a.width || face.y + face.height > a.height))
                throw Error('pad escaped viewport');
            console.log('TEST navigation and drag passed');
            await pressPad(1, -1);
            if (this.view.scale !== 2) throw Error('pad zoom in failed');
            await pressPad(-1, -1);
            if (this.view.scale !== 1.6) throw Error('pad zoom out failed');
            await shortcut(Clutter.KEY_d);
            if (!this.live || !this.pad.drawing) throw Error('live pen inactive');
            const source = (x, y) => {
                const [u, v] = this.view.point(x, y);
                return [a.x + u, a.y + v];
            };
            touchscreen.notify_touch_down(now(), 0, ...source(250, 300));
            await wait();
            touchscreen.notify_touch_motion(now(), 0, ...source(450, 300));
            await wait();
            touchscreen.notify_touch_up(now(), 0);
            await wait();
            if (this.strokes.length !== 1 || this.strokes[0].points.length < 2 || this.drag)
                throw Error('live ink failed');
            const red = await pixel(a.x + 350, a.y + 300);
            if (red.split(',').map(Number)[0] < 225) throw Error('live ink misplaced ' + red);
            await pressPad(-1, 1);
            if (this.pad.drawing || this.strokes.length || !this.live)
                throw Error('live pen did not release input');
            await pressPad(-1, 1);
            if (!this.pad.drawing) throw Error('pad failed to enable live pen');
            await shortcut(Clutter.KEY_d);
            if (!this.live || this.root.reactive || this.pad.drawing || this.view.scale !== 1.6)
                throw Error('keyboard failed to disable live pen');
            await pressPad(1, 1);
            console.log('TEST overlay actions passed');
            if (!device.device_matrix.equal(base)) throw Error('touch mapping not restored');
            if (this.root || this.pointerSignal || this.frame || this.hintTimeout) throw Error('live cleanup failed');
            this.settings.set_boolean('touch-pad', false);
            this.settings.set_string('live-monitor', 'pointer');
            await shortcut(Clutter.KEY_v);
            if (!this.live || this.root.x !== m.x || !this.root.clip_to_allocation)
                throw Error('pointer target failed');
            if (this.pad || !device.device_matrix.equal(base)) throw Error('other touchscreen changed');
            console.log('TEST touchscreen mapping passed', touchscreen.get_device_type());
            const savedX = this.photo.x;
            await shortcut(Clutter.KEY_d);
            if (!this.live || !this.root.reactive || !this.label.visible || this.pad)
                throw Error('keyboard live pen unavailable without pad');
            mouse.notify_button(now(), 1, Clutter.ButtonState.PRESSED);
            await wait();
            mouse.notify_relative_motion(now(), 120, 0);
            await wait();
            mouse.notify_button(now(), 1, Clutter.ButtonState.RELEASED);
            await wait();
            if (!(this.strokes[0]?.points.length > 1) || this.drag || this.photo.x !== savedX)
                throw Error('mouse stroke failed or moved viewport');
            await shortcut(Clutter.KEY_d);
            if (!this.live || this.root.reactive || this.strokes.length || this.label.visible)
                throw Error('live pen did not return to navigation');
            console.log('TEST keyboard live pen passed');
            mouse.notify_relative_motion(now(), -800, 0);
            await wait();
            if (global.get_pointer()[0] >= m.x || this.root.x !== m.x || this.photo.x !== savedX)
                throw Error('zoom moved when pointer crossed monitors');
            this.settings.set_string('live-monitor', 'primary');
            await wait();
            if (this.root) throw Error('display setting change did not stop zoom');
            this.settings.set_boolean('touch-pad', true);
            await shortcut(Clutter.KEY_v);
            const moveMouse = async (x, y) => {
                mouse.notify_absolute_motion(now(), a.x + x, a.y + y);
                await wait();
            };
            const button = async down => {
                mouse.notify_button(now(), 1, down ? Clutter.ButtonState.PRESSED : Clutter.ButtonState.RELEASED);
                await wait();
            };
            const hit = async (dx, dy) => {
                const {face} = this.pad.keys.find(k => k.dx === dx && k.dy === dy);
                await moveMouse(face.x + 28, face.y + 28);
                if (!face.reactive) throw Error('pad missed pointer');
                await button(true);
                await button(false);
            };
            await moveMouse(300, 240);
            if (Math.abs(this.view.x + 300) > 1 || Math.abs(this.view.y + 240) > 1)
                throw Error('pointer tracking failed ' + this.view.x + ',' + this.view.y);
            await hit(1, -1);
            if (this.view.scale !== 2.5 || !this.hint.visible || this.hint.text !== '250%')
                throw Error('mouse zoom or status failed');
            await hit(-1, 1);
            if (!this.pad.drawing) throw Error('mouse pen toggle failed');
            await hit(-1, 1);
            if (this.pad.drawing) throw Error('mouse pen release failed');
            await hit(0, 0);
            if (this.pad.x > a.width / 2) throw Error('mouse corner switch failed');
            const pad = this.pad;
            await moveMouse(pad.x + 28, pad.y + 28);
            await button(true);
            await moveMouse(510, 325);
            await button(false);
            if (pad.active || Math.abs(pad.x - 482) > 1) throw Error('mouse drag failed');
            await wait();
            if (this.hint.visible || this.frame || this.hintTimeout) throw Error('idle source remained');
            this.view.scale = 16;
            this.updateLive();
            await hit(1, -1);
            if (this.view.scale !== 16 || this.hint.visible)
                throw Error('disabled zoom activated');
            console.log('TEST mouse controls and idle cleanup passed');
            let restored = false;
            this.touchMappings.unshift({restore() { throw Error('simulated unplug'); }});
            this.touchMappings.push({restore() { restored = true; }});
            this.disable();
            if (!restored || this.root || this.pointerSignal || this.settings || !device.device_matrix.equal(base))
                throw Error('failure interrupted cleanup');
            original.call(this);
            first.destroy();
            second.destroy();
            console.log('TEST passed');
        })().catch(console.error);
        return GLib.SOURCE_REMOVE;
    });
};
JS
/usr/bin/dbus-run-session -- bash -c '
gsettings set org.gnome.shell welcome-dialog-last-shown-version 51.2
gsettings set org.gnome.shell enabled-extensions "[\"$uuid\"]"
timeout 37 gnome-shell --headless --wayland --no-x11 --virtual-monitor 1280x720 --virtual-monitor 1024x768
' >"$tmp/log" 2>&1 || true
grep -E 'TEST|JS ERROR|Shell-CRITICAL' "$tmp/log" || tail "$tmp/log"
grep -q 'TEST passed' "$tmp/log"
grep -q 'Focus Ink cleanup failed Error: simulated unplug' "$tmp/log"
if grep -E 'JS ERROR|Shell-CRITICAL' "$tmp/log" | grep -v 'Focus Ink cleanup failed Error: simulated unplug'; then
    exit 1
fi
