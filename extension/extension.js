// SPDX-License-Identifier: GPL-3.0-or-later
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import Cairo from 'cairo';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {NavigationPad} from './pad.js';
import {TouchMapping} from './touch.js';
import {View, clamp} from './view.js';

function contains(m, x, y) {
    return x >= m.x && y >= m.y && x < m.x + m.width && y < m.y + m.height;
}

// A disconnected input device must not prevent releasing unrelated resources.
function cleanup(release) {
    try {
        release();
    } catch (error) {
        console.error('Focus Ink cleanup failed', error);
    }
}

const colorNames = {r: 'Red', g: 'Green', b: 'Blue', y: 'Yellow', w: 'White', k: 'Black'};
const colors = {
    r: [1, .16, .2], g: [.1, 1, .4], b: [.1, .6, 1],
    y: [1, .85, 0], w: [1, 1, 1], k: [0, 0, 0],
};

function drawStroke(cr, {points, width, color, shape}) {
    cr.setSourceRGB(...color);
    cr.setLineWidth(width);
    const [x, y] = points[0];
    const [a, b] = points.at(-1);
    cr.moveTo(x, y);
    if (shape === 'box') {
        cr.rectangle(x, y, a - x, b - y);
    } else if (shape === 'pen') {
        for (const p of points)
            cr.lineTo(...p);
    } else {
        cr.lineTo(a, b);
        if (shape === 'arrow') {
            const angle = Math.atan2(b - y, a - x);
            for (const d of [-.5, .5]) {
                cr.moveTo(a, b);
                cr.lineTo(a - width * 5 * Math.cos(angle + d),
                    b - width * 5 * Math.sin(angle + d));
            }
        }
    }
    cr.stroke();
}

export default class FocusInk extends Extension {
    enable() {
        this.settings = this.getSettings();
        this.actions = new Map();
        for (const op of ['live', 'zoom', 'draw', 'in', 'out']) {
            const id = Main.wm.addKeybinding('focus-ink-' + op, this.settings,
                Meta.KeyBindingFlags.IGNORE_AUTOREPEAT, Shell.ActionMode.NORMAL,
                () => this.command(op));
            if (id)
                this.actions.set(id, op);
        }
        this.targetSignal = this.settings.connect('changed::live-monitor', () => {
            if (this.live)
                this.close();
        });
        this.monitorSignal = Main.layoutManager.connect('monitors-changed', () => this.close());
        this.modeSignal = Main.sessionMode.connect('updated', () => this.close());
    }

    disable() {
        try {
            this.close();
        } finally {
            cleanup(() => this.settings.disconnect(this.targetSignal));
            cleanup(() => Main.layoutManager.disconnect(this.monitorSignal));
            cleanup(() => Main.sessionMode.disconnect(this.modeSignal));
            for (const op of this.actions.values())
                cleanup(() => Main.wm.removeKeybinding('focus-ink-' + op));
            this.actions = null;
            this.settings = null;
        }
    }

    close() {
        this.pending = null;
        try {
            if (this.pointerSignal)
                cleanup(() => this.tracker.disconnect(this.pointerSignal));
            if (this.frame)
                cleanup(() => global.compositor.get_laters().remove(this.frame));
            if (this.hintTimeout)
                cleanup(() => GLib.Source.remove(this.hintTimeout));
            cleanup(() => this.pad?.destroy());
            for (const mapping of this.touchMappings ?? [])
                cleanup(() => mapping.restore());
        } finally {
            if (this.live)
                cleanup(() => global.compositor.enable_unredirect());
            if (this.grab)
                cleanup(() => Main.popModal(this.grab));
            if (this.rootSignal)
                cleanup(() => this.root.disconnect(this.rootSignal));
            if (this.repaintSignal)
                cleanup(() => this.ink.disconnect(this.repaintSignal));
            cleanup(() => this.ink?.destroy());
            cleanup(() => this.photo?.destroy());
            cleanup(() => this.swatch?.destroy());
            cleanup(() => this.status?.destroy());
            cleanup(() => this.label?.destroy());
            cleanup(() => this.hint?.destroy());
            cleanup(() => this.root?.destroy());
            this.ink = null;
            this.photo = null;
            this.label = null;
            this.hint = null;
            this.root = null;
            this.tracker = null;
            this.rootSignal = this.repaintSignal = this.pointerSignal = 0;
            this.frame = this.hintTimeout = 0;
            this.status = null;
            this.swatch = null;
            this.grab = null;
            this.touchMappings = this.pad = this.lastPointer = null;
            this.anchor = this.lastScale = null;
            this.live = false;
            this.drag = this.strokes = this.view = this.monitor = null;
        }
    }

    startLive() {
        const target = this.settings.get_string('live-monitor');
        const layout = Main.layoutManager;
        const [x, y] = global.get_pointer();
        let monitor;
        if (target === 'pointer')
            monitor = layout.monitors.find(m => contains(m, x, y));
        else if (target === 'primary')
            monitor = layout.primaryMonitor;
        else
            monitor = layout.monitors[global.backend.get_monitor_manager()
                .get_monitor_for_connector(target)];
        if (!monitor) {
            Main.notify('Focus Ink', 'Selected display unavailable. Check Live zoom preferences.');
            return;
        }

        this.monitor = monitor;
        this.view = new View(monitor.width, monitor.height);
        this.view.zoom(this.settings.get_int('initial-zoom'), monitor.width / 2, monitor.height / 2);
        // Keep the clone outside its source tree. No grab or input region:
        // the real pointer remains over the same application pixel.
        this.root = new Clutter.Actor({
            x: monitor.x, y: monitor.y, width: monitor.width, height: monitor.height,
            clip_to_allocation: true, reactive: false,
        });
        this.photo = new Clutter.Clone({source: Main.uiGroup, reactive: false});
        this.root.add_child(this.photo);
        global.stage.add_child(this.root);
        global.compositor.disable_unredirect();
        this.live = true;
        const seat = global.stage.context.get_backend().get_default_seat();
        this.touchMappings = seat.list_devices()
            .filter(d => d.get_device_type() === Clutter.InputDeviceType.TOUCHSCREEN_DEVICE &&
                d.device_matrix?.is_2d())
            .map(d => new TouchMapping(d));
        this.tracker = global.backend.get_cursor_tracker();
        this.updateLive();
        if (this.settings.get_boolean('touch-pad')) {
            this.pad = new NavigationPad(this.root, this.touchMappings.some(m => m.applied), (dx, dy, fraction) => {
                const v = this.view;
                v.move(v.x - dx * v.width * fraction, v.y - dy * v.height * fraction);
                this.anchor = [v.x / (1 - v.scale), v.y / (1 - v.scale)];
                this.renderLive();
            }, action => this.padAction(action));
            this.pad.update(this.view);
            this.pad.pointerAt(x - monitor.x, y - monitor.y);
        }
        // Pad buttons consume their own touches before they bubble here.
        this.rootSignal = this.root.connect('event', (_, event) => this.drawLive(event));
        this.pointerSignal = this.tracker.connect('position-invalidated', () => {
            if (this.frame)
                return;
            this.frame = global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
                this.frame = 0;
                this.updateLive();
                return GLib.SOURCE_REMOVE;
            });
        });
        this.hint = new St.Label({style_class: 'osd-window focus-ink-status', x: 16, y: 16});
        this.root.add_child(this.hint);
        this.showZoom();
    }

    showZoom() {
        this.hint.text = Math.round(this.view.scale * 100) + '%';
        this.hint.y = this.label?.visible ? this.label.y + this.label.get_preferred_height(-1)[1] + 8 : 16;
        this.hint.show();
        if (this.hintTimeout)
            GLib.Source.remove(this.hintTimeout);
        this.hintTimeout = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1100, () => {
            this.hintTimeout = 0;
            this.hint.hide();
            return GLib.SOURCE_REMOVE;
        });
    }

    padAction(action) {
        if (action === 'exit') {
            this.close();
        } else {
            this.command(action);
        }
    }

    toggleLivePen() {
        if (!this.ink) {
            this.strokes = [];
            this.createInk(this.monitor.width, this.monitor.height);
            this.root.insert_child_above(this.ink, this.photo);
            this.label = new St.Label({x: 16, y: 16, text: 'Live Pen · Turning off clears ink',
                style_class: 'osd-window focus-ink-status'});
            this.root.add_child(this.label);
        }
        this.root.reactive = !this.root.reactive;
        this.label.visible = this.root.reactive;
        this.hint.hide();
        this.drag = null;
        this.strokes.length = 0;
        this.ink.queue_repaint();
        if (this.pad) {
            this.pad.drawing = this.root.reactive;
            this.pad.layout();
        }
    }

    drawLive(event) {
        if (!this.root.reactive)
            return Clutter.EVENT_PROPAGATE;
        const T = Clutter.EventType;
        const type = event.type();
        const mouse = type === T.BUTTON_PRESS || type === T.BUTTON_RELEASE || type === T.MOTION;
        if (!mouse && ![T.TOUCH_BEGIN, T.TOUCH_UPDATE, T.TOUCH_END, T.TOUCH_CANCEL].includes(type))
            return Clutter.EVENT_PROPAGATE;
        if (mouse && type !== T.MOTION && event.get_button() !== 1)
            return Clutter.EVENT_STOP;
        const slot = mouse ? 'mouse' : event.get_event_sequence()?.get_slot();
        // Physical touches have already passed through the inverse mapping.
        // Mouse coordinates are still in the displayed viewport.
        const point = () => {
            const local = this.local(event.get_coords());
            return mouse || !this.touchMappings.some(m => m.applied) ? this.view.point(...local) : local;
        };
        if ((type === T.TOUCH_BEGIN || type === T.BUTTON_PRESS) && !this.drag) {
            this.drag = {slot, points: [point()], shape: 'pen',
                width: this.settings.get_int('pen-width') / this.view.scale, color: colors.r};
            this.strokes.push(this.drag);
            this.ink.queue_repaint();
        } else if (this.drag && this.drag.slot === slot) {
            if (type === T.TOUCH_UPDATE || type === T.MOTION) {
                this.drag.points.push(point());
                this.ink.queue_repaint();
            } else {
                this.drag = null;
            }
        }
        return Clutter.EVENT_STOP;
    }

    updateLive() {
        const [point] = this.tracker.get_pointer();
        const {x, y} = point;
        const v = this.view;
        // Hold the last position on exit. Never move the zoom to a neighbour.
        const inside = contains(this.monitor, x, y);
        // A stationary mouse must not undo a touch pan on the next frame.
        const moved = this.lastPointer?.[0] !== x || this.lastPointer?.[1] !== y;
        if (!moved && this.lastScale === v.scale)
            return;
        this.lastPointer = [x, y];
        const onPad = this.pad?.pointerAt(x - this.monitor.x, y - this.monitor.y);
        if (moved && inside && !this.root.reactive && !onPad && !this.pad?.active) {
            this.anchor = this.local([x, y]);
        } else if (this.lastScale === v.scale) {
            return;
        }
        this.lastScale = v.scale;
        const [localX, localY] = this.anchor ?? [v.width / 2, v.height / 2];
        v.move((1 - v.scale) * localX, (1 - v.scale) * localY);
        this.renderLive();
    }

    renderLive() {
        const v = this.view;
        this.pad?.update(v);
        if (this.strokes?.length)
            this.ink.queue_repaint();
        this.photo.set_position(...v.frame(this.monitor));
        this.photo.set_scale(v.scale, v.scale);
        for (const mapping of this.touchMappings)
            mapping.update(global.stage, this.monitor, v);
    }

    async command(op) {
        if (this.live && op === 'draw') {
            this.toggleLivePen();
            return;
        }
        if (this.live && (op === 'in' || op === 'out')) {
            this.view.scale = Math.min(16, this.view.scale * (op === 'in' ? 1.25 : 0.8));
            if (this.view.scale <= 1)
                this.close();
            else {
                this.updateLive();
                this.showZoom();
            }
            return;
        }
        if (op === 'live') {
            const active = this.live;
            this.close();
            if (!active) {
                try {
                    this.startLive();
                } catch (error) {
                    this.close();
                    console.error(error);
                    Main.notifyError('Focus Ink', error.message);
                }
            }
            return;
        }
        if (this.live)
            this.close();
        if (this.root) {
            if (op === 'zoom')
                this.close();
            else if (op === 'draw')
                this.togglePen();
            else
                this.step(op === 'in' ? 1 : -1);
            return;
        }
        if (this.pending || op === 'out')
            return;
        const [x, y] = global.get_pointer();
        const monitor = Main.layoutManager.monitors.find(m => contains(m, x, y));
        if (!monitor)
            return;
        const token = this.pending = {};
        try {
            const [content] = await new Shell.Screenshot().screenshot_stage_to_content();
            if (this.pending !== token || Main.actionMode !== Shell.ActionMode.NORMAL)
                return;
            this.open(content, monitor, x, y, op);
        } catch (error) {
            if (this.pending === token) {
                this.close();
                console.error(error);
                Main.notifyError('Focus Ink', error.message);
            }
        } finally {
            if (this.pending === token)
                this.pending = null;
        }
    }

    createInk(width, height) {
        this.ink = new St.DrawingArea({width, height});
        this.repaintSignal = this.ink.connect('repaint', area => {
            const cr = area.get_context();
            try {
                cr.translate(this.view.x, this.view.y);
                cr.scale(this.view.scale, this.view.scale);
                cr.setLineCap(Cairo.LineCap.ROUND);
                cr.setLineJoin(Cairo.LineJoin.ROUND);
                for (const stroke of this.strokes)
                    drawStroke(cr, stroke);
            } finally {
                cr.$dispose();
            }
        });
    }

    open(content, monitor, x, y, op) {
        this.monitor = monitor;
        const {width, height} = monitor;
        this.view = new View(width, height);
        this.pen = op === 'draw';
        this.width = this.settings.get_int('pen-width');
        this.color = 'r';
        this.strokes = [];
        if (!this.pen)
            this.view.zoom(this.settings.get_int('initial-zoom'), x - monitor.x, y - monitor.y);

        this.root = new St.Widget({reactive: true, clip_to_allocation: true,
            x: monitor.x, y: monitor.y, width, height, style_class: 'focus-ink-frozen'});
        this.photo = new Clutter.Actor({content, width: global.stage.width,
            height: global.stage.height});
        this.createInk(width, height);
        this.label = new St.BoxLayout({x: 16, y: 16, style_class: 'osd-window focus-ink-status'});
        this.swatch = new St.Widget({y_align: Clutter.ActorAlign.CENTER});
        this.status = new St.Label();
        this.label.add_child(this.swatch);
        this.label.add_child(this.status);
        for (const actor of [this.photo, this.ink, this.label])
            this.root.add_child(actor);
        this.rootSignal = this.root.connect('captured-event', (_, event) => {
            try {
                this.handle(event);
            } catch (error) {
                console.error(error);
                this.close();
            }
            return Clutter.EVENT_STOP;
        });
        Main.layoutManager.addTopChrome(this.root, {trackFullscreen: false});
        this.grab = Main.pushModal(this.root);
        this.refresh();
    }

    refresh() {
        const v = this.view;
        this.photo.set_position(...v.frame(this.monitor));
        this.photo.set_scale(v.scale, v.scale);
        this.swatch.visible = this.pen;
        this.swatch.style_class = 'focus-ink-swatch focus-ink-' + this.color;
        const tool = this.pen ? colorNames[this.color] + ' · ' + this.width + ' px' : 'Pan';
        const scale = Math.round(v.scale * 100) + '%';
        this.status.text = scale + '   ' + tool + '   D Switch   H Hide   Esc Exit';
        if (this.label.get_preferred_width(-1)[1] > v.width - 32)
            this.status.text = scale + '   Esc Exit\n' + tool;
        this.ink.queue_repaint();
    }

    local([x, y]) {
        const m = this.monitor;
        return [clamp(x - m.x, m.width), clamp(y - m.y, m.height)];
    }

    step(delta, p = this.local(global.get_pointer())) {
        this.drag = null;
        this.view.zoom(this.view.scale * 1.25 ** delta, ...p);
        this.refresh();
    }

    togglePen() {
        this.drag = null;
        this.pen = !this.pen;
        this.refresh();
    }

    handle(e) {
        const T = Clutter.EventType;
        const type = e.type();
        if (type === T.KEY_PRESS)
            return this.key(e);
        if (![T.SCROLL, T.BUTTON_PRESS, T.BUTTON_RELEASE, T.MOTION].includes(type))
            return;
        const [x, y] = this.local(e.get_coords());
        const v = this.view;
        if (type === T.SCROLL) {
            const dir = e.get_scroll_direction();
            const S = Clutter.ScrollDirection;
            if (dir === S.SMOOTH)
                this.step(-e.get_scroll_delta()[1], [x, y]);
            else if (dir === S.UP || dir === S.DOWN)
                this.step(dir === S.UP ? 1 : -1, [x, y]);
        } else if (type === T.BUTTON_RELEASE) {
            this.drag = null;
        } else if (type === T.BUTTON_PRESS) {
            if (e.get_button() === 3)
                return this.close();
            if (e.get_button() === 2 || !this.pen) {
                this.drag = {dx: x - v.x, dy: y - v.y};
            } else if (e.get_button() === 1) {
                const state = e.get_state();
                const M = Clutter.ModifierType;
                const shift = state & M.SHIFT_MASK;
                const ctrl = state & M.CONTROL_MASK;
                const shape = ctrl ? (shift ? 'arrow' : 'box') : (shift ? 'line' : 'pen');
                this.drag = {points: [v.point(x, y)], width: this.width / v.scale,
                    color: colors[this.color], shape};
                this.strokes.push(this.drag);
                this.ink.queue_repaint();
            }
        } else if (this.drag?.points) {
            this.drag.points[this.drag.shape === 'pen' ? this.drag.points.length : 1] = v.point(x, y);
            this.ink.queue_repaint();
        } else if (this.drag) {
            v.move(x - this.drag.dx, y - this.drag.dy);
            this.refresh();
        }
    }

    key(e) {
        const key = e.get_key_symbol();
        if (e.get_flags() & Clutter.EventFlags.FLAG_REPEATED)
            return;
        if (key === Clutter.KEY_Escape)
            return this.close();
        const id = global.display.get_keybinding_action(e.get_key_code(), e.get_state());
        if (this.actions.has(id))
            return this.command(this.actions.get(id));
        if ([Clutter.KEY_equal, Clutter.KEY_plus, Clutter.KEY_KP_Add].includes(key))
            return this.step(1);
        if ([Clutter.KEY_minus, Clutter.KEY_KP_Subtract].includes(key))
            return this.step(-1);
        const letter = String.fromCharCode(key).toLowerCase();
        if (letter === 'd')
            return this.togglePen();
        if (letter === 'h')
            this.label.visible = !this.label.visible;
        else if (letter === 'z' || key === Clutter.KEY_BackSpace)
            this.strokes.pop();
        else if (letter === 'c')
            this.strokes.length = 0;
        else if (letter in colors) {
            this.color = letter;
            this.pen = true;
        } else if (letter === '[' || letter === ']')
            this.width = Math.max(1, Math.min(32, this.width + (letter === '[' ? -1 : 1)));
        else
            return;
        this.drag = null;
        this.refresh();
    }
}
