import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class Preferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage({title: 'Focus Ink'});
        window.add(page);
        const live = new Adw.PreferencesGroup({
            title: 'Live zoom',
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
        const pad = new Adw.SwitchRow({title: 'Touch navigation arrows',
            subtitle: 'For the next live zoom on a mapped touchscreen. Hold arrows to pan. Drag the center to reposition or tap it to switch corners.'});
        settings.bind('touch-pad', pad, 'active', Gio.SettingsBindFlags.DEFAULT);
        live.add(pad);
        const keys = new Adw.PreferencesGroup({
            title: 'Global shortcuts',
            description: 'Enter a GTK shortcut such as &lt;Control&gt;&lt;Alt&gt;z and press Enter. Clear to disable. Choose shortcuts unused by other apps and GNOME.',
        });
        page.add(keys);
        const names = {live: 'Toggle live zoom', zoom: 'Start or exit zoom', draw: 'Start drawing or switch tools',
            in: 'Zoom in', out: 'Zoom out while active'};
        for (const [op, title] of Object.entries(names)) {
            const key = 'focus-ink-' + op;
            const row = new Adw.EntryRow({title, show_apply_button: true,
                text: settings.get_strv(key)[0] ?? ''});
            row.connect('apply', () => {
                const text = row.text.trim();
                const [ok, code, mods] = Gtk.accelerator_parse(text);
                const name = ok ? Gtk.accelerator_name(code, mods) : '';
                const duplicate = Object.keys(names).some(other => other !== op &&
                    settings.get_strv('focus-ink-' + other).some(value => {
                        const [, k, m] = Gtk.accelerator_parse(value);
                        return code === k && mods === m;
                    }));
                if (text && (!ok || !Gtk.accelerator_valid(code, mods) || duplicate ||
                    (!mods && code < 256) || code === Gdk.KEY_Escape)) {
                    window.add_toast(new Adw.Toast({title: 'Invalid or duplicate shortcut'}));
                } else {
                    settings.set_strv(key, text ? [name] : []);
                }
                row.text = settings.get_strv(key)[0] ?? '';
            });
            keys.add(row);
        }
        const defaults = new Adw.PreferencesGroup({title: 'New sessions'});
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
    }
}
