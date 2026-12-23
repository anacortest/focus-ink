import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const shortcuts = {
    'focus-ink-live': 'Toggle Live Zoom',
    'focus-ink-zoom': 'Toggle Frozen Zoom',
    'focus-ink-draw': 'Toggle Drawing',
    'focus-ink-in': 'Zoom In',
    'focus-ink-out': 'Zoom Out',
};

function conflict(settings, key, values) {
    for (const [other, title] of Object.entries(shortcuts)) {
        if (other === key)
            continue;
        for (const value of settings.get_strv(other)) {
            const [ok, code, mods] = Gtk.accelerator_parse(value);
            if (ok && values.includes(Gtk.accelerator_name(code, mods)))
                return title;
        }
    }
    return null;
}

function recordShortcut(window, settings, key, row) {
    const prompt = 'Press a key combination, then choose Apply. Escape cancels.';
    const dialog = new Adw.AlertDialog({heading: shortcuts[key], body: prompt});
    const preview = new Gtk.ShortcutLabel({disabled_text: 'Waiting for shortcut…'});
    dialog.extra_child = preview;
    dialog.add_response('cancel', 'Cancel');
    dialog.add_response('apply', 'Apply');
    dialog.close_response = 'cancel';
    dialog.default_response = 'apply';
    dialog.set_response_appearance('apply', Adw.ResponseAppearance.SUGGESTED);
    dialog.set_response_enabled('apply', false);

    const controller = new Gtk.EventControllerKey({propagation_phase: Gtk.PropagationPhase.CAPTURE});
    controller.connect('key-pressed', (source, keyval, _code, state) => {
        const mods = state & Gtk.accelerator_get_default_mod_mask();
        if (keyval === Gdk.KEY_Escape) {
            dialog.close();
            return true;
        }
        if ([Gdk.KEY_Tab, Gdk.KEY_ISO_Left_Tab, Gdk.KEY_Return, Gdk.KEY_KP_Enter,
            Gdk.KEY_space].includes(keyval) && !(mods & ~Gdk.ModifierType.SHIFT_MASK))
            return false;
        if (source.get_current_event()?.is_modifier())
            return true;

        const code = Gdk.keyval_to_lower(keyval);
        const valid = Gtk.accelerator_valid(code, mods) &&
            (mods !== 0 || (code >= Gdk.KEY_F1 && code <= Gdk.KEY_F35));
        const name = valid ? Gtk.accelerator_name(code, mods) : '';
        const other = valid && conflict(settings, key, [name]);
        preview.accelerator = name;
        dialog.body = !valid ? 'Include a modifier or use a function key.' :
            other ? 'Already used by “' + other + '”. Try another shortcut.' : prompt;
        dialog.set_response_enabled('apply', valid && !other);
        if (valid && !other)
            dialog.default_widget?.grab_focus();
        return true;
    });
    dialog.add_controller(controller);
    const surface = window.get_surface();
    dialog.connect('response', (_, response) => {
        surface.restore_system_shortcuts();
        if (response === 'apply' && preview.accelerator)
            settings.set_strv(key, [preview.accelerator]);
    });
    dialog.connect('closed', () => row.grab_focus());
    dialog.present(window);
    surface.inhibit_system_shortcuts(null);
}

function shortcutRow(window, settings, key, title) {
    const row = new Adw.ActionRow({title, activatable: true});
    const label = new Gtk.ShortcutLabel({disabled_text: 'Disabled'});
    row.add_suffix(label);
    const refresh = () => {
        label.accelerator = settings.get_strv(key).join(' ');
    };
    refresh();
    const id = settings.connect('changed::' + key, refresh);
    window.connect('close-request', () => {
        settings.disconnect(id);
        return false;
    });
    row.connect('activated', () => recordShortcut(window, settings, key, row));
    for (const [text, icon, callback] of [
        ['Disable', 'action-unavailable-symbolic', () => settings.set_strv(key, [])],
        ['Reset', 'edit-undo-symbolic', () => {
            const defaults = settings.get_default_value(key).deepUnpack();
            const other = conflict(settings, key, defaults);
            if (other)
                window.add_toast(new Adw.Toast({title: 'Default shortcut used by “' + other + '”'}));
            else
                settings.reset(key);
        }],
    ]) {
        const button = new Gtk.Button({icon_name: icon, tooltip_text: text + ' — ' + title,
            valign: Gtk.Align.CENTER, css_classes: ['flat']});
        button.connect('clicked', callback);
        row.add_suffix(button);
    }
    return row;
}

export default class Preferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage({title: 'Focus Ink'});
        window.add(page);
        const live = new Adw.PreferencesGroup({
            title: 'Live Zoom',
            description: 'Zoom stays on one display until you toggle it off. Changing the display stops active live zoom.',
        });
        page.add(live);
        const ids = ['pointer', 'primary'];
        const labels = ['Pointer location at activation', 'Primary display'];
        const monitors = Gdk.Display.get_default().get_monitors();
        for (let i = 0; i < monitors.get_n_items(); i++) {
            const monitor = monitors.get_item(i);
            const connector = monitor.get_connector();
            if (!connector)
                continue;
            ids.push(connector);
            labels.push((monitor.get_model() || 'Display') + ' · ' + connector);
        }
        const current = settings.get_string('live-monitor');
        if (!ids.includes(current)) {
            ids.push(current);
            labels.push(current + ' (disconnected)');
        }
        const target = new Adw.ComboRow({title: 'Display', model: Gtk.StringList.new(labels),
            selected: ids.indexOf(current)});
        target.connect('notify::selected', () =>
            settings.set_string('live-monitor', ids[target.selected]));
        live.add(target);
        const pad = new Adw.SwitchRow({title: 'Touch Controls',
            subtitle: 'Show a movable pad for touch and mouse input next time you zoom.'});
        settings.bind('touch-pad', pad, 'active', Gio.SettingsBindFlags.DEFAULT);
        live.add(pad);
        const keys = new Adw.PreferencesGroup({
            title: 'Global Shortcuts',
            description: 'Select an action to record a shortcut. Avoid combinations used by other apps or GNOME.',
        });
        page.add(keys);
        for (const [key, title] of Object.entries(shortcuts))
            keys.add(shortcutRow(window, settings, key, title));
        const defaults = new Adw.PreferencesGroup({title: 'Defaults'});
        page.add(defaults);
        for (const [key, title, lower, upper] of [
            ['initial-zoom', 'Starting magnification (×)', 2, 12],
            ['pen-width', 'Pen width (px)', 1, 32],
        ]) {
            const row = Adw.SpinRow.new_with_range(lower, upper, 1);
            row.title = title;
            settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
            defaults.add(row);
        }
        const support = new Adw.PreferencesGroup({title: 'Support Focus Ink'});
        const donate = new Gtk.LinkButton({label: 'Donate via PayPal ↗',
            uri: this.metadata.donations.custom, halign: Gtk.Align.START});
        support.add(donate);
        page.add(support);
    }
}
