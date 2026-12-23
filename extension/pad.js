// SPDX-License-Identifier: GPL-3.0-or-later
import Atk from 'gi://Atk';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

const SIZE = 56;
const STEP = 62;
const INSET = 24;
const REPEAT_MS = 32;
const PAN_PER_SECOND = 0.7;
const KEYS = [
    ['zoom-out', -1, -1, 'out', 'Zoom Out'],
    ['zoom-in', 1, -1, 'in', 'Zoom In'],
    ['document-edit', -1, 1, 'draw', 'Toggle Live Pen'],
    ['window-close', 1, 1, 'exit', 'Exit Live Zoom and Discard Ink'],
    ['go-up', 0, -1, null, 'Pan Up'],
    ['go-previous', -1, 0, null, 'Pan Left'],
    ['list-drag-handle', 0, 0, null, 'Move Controls'],
    ['go-next', 1, 0, null, 'Pan Right'],
    ['go-down', 0, 1, null, 'Pan Down'],
];

export class NavigationPad {
    constructor(root, mapped, pan, activate) {
        this.pan = pan;
        this.activate = activate;
        this.keys = [];
        this.corner(false, root);
        this.targets = new Clutter.Actor({width: root.width, height: root.height});
        root.add_child(this.targets);
        for (const [icon, dx, dy, action, name] of KEYS) {
            const face = new St.Button({
                width: SIZE, height: SIZE, style_class: 'button focus-ink-key',
                accessible_name: name,
                accessible_role: action === 'draw' ? Atk.Role.TOGGLE_BUTTON : Atk.Role.PUSH_BUTTON,
                child: new St.Icon({icon_name: icon + '-symbolic', icon_size: 26}),
            });
            root.add_child(face);
            const key = {face, dx, dy, action, icon, name};
            this.keys.push(key);
            // Mouse uses displayed coordinates. Only pick the hovered face on a
            // calibrated touchscreen, so the pad does not mask unrelated taps.
            face.reactive = !mapped;
            key.event = face.connect('captured-event', (_, e) => this.input(key, e));
            key.click = face.connect('clicked', () => {
                if (!key.disabled && !this.active) {
                    this.begin(key, 'assistive', [0, 0]);
                    this.end();
                }
            });
            if (mapped) {
                key.target = new Clutter.Actor({reactive: true, width: SIZE, height: SIZE});
                this.targets.add_child(key.target);
                key.touch = key.target.connect('touch-event', (_, e) => this.input(key, e));
            }
        }
        this.mapped = mapped;
    }

    keyAt(x, y) {
        return this.keys.find(({face}) => x >= face.x && y >= face.y &&
            x < face.x + SIZE && y < face.y + SIZE);
    }

    pointerAt(x, y) {
        const over = this.keyAt(x, y);
        if (this.mapped && over !== this.hovered) {
            this.hovered = over;
            for (const key of this.keys) {
                key.face.reactive = key === over || (this.active === key && this.slot === 'mouse');
            }
            // Refresh Shell's cached pick before the next button press.
            over?.face.queue_relayout();
        }
        return Boolean(over);
    }

    input(key, event) {
        const T = Clutter.EventType;
        const type = event.type();
        const mouse = [T.BUTTON_PRESS, T.BUTTON_RELEASE, T.MOTION].includes(type);
        if (!mouse && ![T.TOUCH_BEGIN, T.TOUCH_UPDATE, T.TOUCH_END, T.TOUCH_CANCEL].includes(type))
            return Clutter.EVENT_PROPAGATE;
        const slot = mouse ? 'mouse' : event.get_event_sequence()?.get_slot();
        if (mouse && type !== T.MOTION && event.get_button() !== 1)
            return Clutter.EVENT_STOP;
        if (type === T.TOUCH_BEGIN || type === T.BUTTON_PRESS) {
            // A parked pointer can overlap a different remapped touch target.
            if (!mouse && this.mapped) {
                const [sx, sy] = event.get_coords();
                const [ox, oy] = this.targets.get_parent().get_position();
                const x = (sx - ox) * this.view.scale + this.view.x;
                const y = (sy - oy) * this.view.scale + this.view.y;
                key = this.keyAt(x, y);
                if (!key)
                    return Clutter.EVENT_PROPAGATE;
            }
            if (!key.disabled && !this.active)
                this.begin(key, slot, event.get_coords());
        } else if (this.active && this.slot === slot) {
            if (type === T.TOUCH_CANCEL)
                this.stop();
            else if (type === T.TOUCH_END || type === T.BUTTON_RELEASE)
                this.end();
            else if (this.drag)
                this.moveHandle(event);
        }
        return Clutter.EVENT_STOP;
    }

    begin(key, slot, [x, y]) {
        this.active = key;
        this.slot = slot;
        if (!key.action && (key.dx || key.dy)) {
            this.pan(key.dx, key.dy, 0.14);
            if (!key.disabled && slot !== 'assistive') {
                this.delay = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 350, () => {
                    this.delay = 0;
                    this.repeat = GLib.timeout_add(GLib.PRIORITY_DEFAULT, REPEAT_MS, () => {
                        this.pan(key.dx, key.dy, PAN_PER_SECOND * REPEAT_MS / 1000);
                        if (!key.disabled)
                            return GLib.SOURCE_CONTINUE;
                        this.repeat = 0;
                        return GLib.SOURCE_REMOVE;
                    });
                    return GLib.SOURCE_REMOVE;
                });
            }
        } else if (!key.action) {
            this.drag = {x, y, startX: this.x, startY: this.y, moved: false};
        }
        this.layout();
    }

    end() {
        if (this.drag && !this.drag.moved)
            this.corner(this.x + SIZE / 2 >= this.view.width / 2, this.view);
        const {action} = this.active;
        this.stop();
        if (action)
            this.activate(action);
    }

    corner(left, area) {
        this.x = left ? INSET + STEP : area.width - INSET - STEP - SIZE;
        this.y = area.height - INSET - STEP - SIZE;
    }

    moveHandle(event) {
        const [x, y] = event.get_coords();
        const d = this.drag;
        const scale = this.slot === 'mouse' || !this.mapped ? 1 : this.view.scale;
        const dx = (x - d.x) * scale;
        const dy = (y - d.y) * scale;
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
        if (this.delay)
            GLib.Source.remove(this.delay);
        if (this.repeat)
            GLib.Source.remove(this.repeat);
        this.delay = this.repeat = 0;
        if (this.mapped && this.active && this.active !== this.hovered)
            this.active.face.reactive = false;
        this.drag = this.slot = this.active = null;
        this.layout();
    }

    destroy() {
        this.stop();
        for (const key of this.keys) {
            key.face.disconnect(key.event);
            key.face.disconnect(key.click);
            if (key.target)
                key.target.disconnect(key.touch);
        }
        this.targets.destroy();
        this.targets = null;
        this.keys = [];
    }

    update(view) {
        this.view = view;
        this.targets.set_position(...view.point(0, 0));
        this.targets.set_scale(1 / view.scale, 1 / view.scale);
        this.layout();
    }

    layout() {
        const v = this.view;
        for (const key of this.keys) {
            const {dx, dy, face, target, action} = key;
            face.set_position(this.x + dx * STEP, this.y + dy * STEP);
            target?.set_position(face.x, face.y);
            key.disabled = action ? action === 'in' && v.scale >= 16 :
                (dx < 0 && v.x >= 0) || (dy < 0 && v.y >= 0) ||
                (dx > 0 && -v.x >= v.width * (v.scale - 1)) ||
                (dy > 0 && -v.y >= v.height * (v.scale - 1));
            const checked = action === 'draw' && Boolean(this.drawing);
            face.checked = checked;
            if (action === 'draw')
                face.child.icon_name = (checked ? 'object-select' : key.icon) + '-symbolic';
            face.opacity = key.disabled ? 165 : 255;
            face.set_style_pseudo_class(key.disabled ? 'insensitive' :
                this.active === key ? 'active' : checked ? 'checked' : null);
            face.accessible_name = key.name +
                (key.disabled ? ' (unavailable)' : checked ? ' (on)' : '');
        }
    }
}
