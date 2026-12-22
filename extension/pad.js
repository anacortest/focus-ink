import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

const SIZE = 56;
const STEP = 62;
const INSET = 24;
const KEYS = [
    ['zoom-out-symbolic', -1, -1, 'out', 'Zoom out'],
    ['zoom-in-symbolic', 1, -1, 'in', 'Zoom in'],
    ['document-edit-symbolic', -1, 1, 'draw', 'Toggle live drawing'],
    ['window-close-symbolic', 1, 1, 'exit', 'Exit live zoom'],
    ['↑', 0, -1], ['←', -1, 0], ['✥', 0, 0], ['→', 1, 0], ['↓', 0, 1],
];

// Paint in screen space, but receive touches in the same inverse-mapped
// coordinates as applications. Shrink the hit regions along with the viewport.
export class NavigationPad {
    constructor(root, pan, activate) {
        this.pan = pan;
        this.keys = [];
        this.corner(false, root);
        this.targets = new Clutter.Actor({width: root.width, height: root.height});
        root.add_child(this.targets);
        for (const [symbol, dx, dy, action, name] of KEYS) {
            const face = new St.Bin({width: SIZE, height: SIZE,
                accessible_name: name ?? symbol,
                child: action ? new St.Icon({icon_name: symbol, icon_size: 26,
                    style: 'color: white;', x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER}) : new St.Label({text: symbol, x_align: Clutter.ActorAlign.CENTER,
                    y_align: Clutter.ActorAlign.CENTER, style: 'font-size: 28px; font-weight: bold; color: white;'})});
            root.add_child(face);
            const target = new Clutter.Actor({reactive: true, width: SIZE, height: SIZE});
            this.targets.add_child(target);
            const key = {face, target, dx, dy, action};
            this.keys.push(key);
            target.connect('touch-event', (_, event) => {
                const type = event.type();
                const slot = event.get_event_sequence()?.get_slot();
                if (type === Clutter.EventType.TOUCH_BEGIN && !this.active) {
                    this.active = key;
                    this.slot = slot;
                    this.next = GLib.get_monotonic_time() + 350000;
                    if (action) {
                        this.layout();
                        return Clutter.EVENT_STOP;
                    }
                    if (dx || dy)
                        this.pan(dx, dy, 0.14);
                    else {
                        const [x, y] = event.get_coords();
                        this.drag = {x, y, startX: this.x, startY: this.y, moved: false};
                    }
                    this.layout();
                } else if (type === Clutter.EventType.TOUCH_CANCEL) {
                    this.stop();
                } else if (slot === this.slot && this.active) {
                    if (type === Clutter.EventType.TOUCH_UPDATE && this.drag)
                        this.moveHandle(event);
                    if (type === Clutter.EventType.TOUCH_END) {
                        if (this.drag && !this.drag.moved)
                            this.corner(this.x + SIZE / 2 >= this.view.width / 2, this.view);
                        const operation = this.active.action;
                        this.stop();
                        if (operation)
                            activate(operation);
                    }
                }
                return Clutter.EVENT_STOP;
            });
        }
    }

    corner(left, area) {
        this.x = left ? INSET + STEP : area.width - INSET - STEP - SIZE;
        this.y = area.height - INSET - STEP - SIZE;
    }

    moveHandle(event) {
        const [x, y] = event.get_coords();
        const d = this.drag;
        // Incoming coordinates already have the inverse touch transform.
        // Convert the displacement back to screen pixels, preserving grip offset.
        const dx = (x - d.x) * this.view.scale;
        const dy = (y - d.y) * this.view.scale;
        if (!d.moved && Math.hypot(dx, dy) < 10)
            return;
        d.moved = true;
        const limit = (pos, extent) => Math.round(Math.max(STEP,
            Math.min(pos, extent - STEP - SIZE)));
        this.x = limit(d.startX + dx, this.view.width);
        this.y = limit(d.startY + dy, this.view.height);
        this.layout();
    }

    stop() {
        this.drag = null;
        this.slot = null;
        this.active = null;
        this.layout();
    }

    tick() {
        if (!this.active || this.active.action)
            return;
        const now = GLib.get_monotonic_time();
        const {dx, dy} = this.active;
        if ((dx || dy) && now >= this.next) {
            this.pan(dx, dy, Math.min(0.06, (now - this.next) / 1000000 * 0.7));
            this.next = now;
        }
    }

    update(view) {
        this.view = view;
        this.targets.set_position(...view.point(0, 0));
        this.targets.set_scale(1 / view.scale, 1 / view.scale);
        this.layout();
    }

    layout() {
        const v = this.view;
        const {x, y} = this;
        for (const key of this.keys) {
            const {dx, dy, face, target} = key;
            face.set_position(x + dx * STEP, y + dy * STEP);
            target.set_position(face.x, face.y);
            const edge = key.action ? key.action === 'in' && v.scale >= 16 :
                (dx < 0 && v.x >= 0) || (dy < 0 && v.y >= 0) ||
                (dx > 0 && -v.x >= v.width * (v.scale - 1)) ||
                (dy > 0 && -v.y >= v.height * (v.scale - 1));
            const background = key === this.active ? '#2563eb' :
                key.action === 'exit' ? 'rgba(153,27,27,0.94)' :
                key.action === 'draw' && this.drawing ? '#2563eb' :
                dx || dy ? 'rgba(17,24,39,0.86)' : 'rgba(51,65,85,0.88)';
            face.style = 'background-color: ' + background +
                '; border-radius: 17px; border: 1px solid rgba(255,255,255,0.55);';
            face.opacity = edge ? 120 : 255;
        }
    }
}
