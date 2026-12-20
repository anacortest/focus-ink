import Graphene from 'gi://Graphene';

// Mutter maps the touchscreen's unit square into normalized stage coordinates.
// Only transform a device mapped entirely to this display. In particular,
// never shrink a full-desktop mapping onto a single output.
export function touchMatrix(original, stage, monitor, view) {
    const [ok, a, b, c, d, tx, ty] = original.to_2d();
    if (!ok)
        return null;
    const {width, height} = stage;
    for (const u of [0, 1]) {
        for (const v of [0, 1]) {
            const x = (a * u + c * v + tx) * width - monitor.x;
            const y = (b * u + d * v + ty) * height - monitor.y;
            // Allow rounding of normalized coordinates stored as floats.
            if (x < -0.01 || y < -0.01 || x > monitor.width + 0.01 || y > monitor.height + 0.01)
                return null;
        }
    }

    // Undo the clone transform while preserving orientation and calibration.
    const [originX, originY] = view.point(tx * width - monitor.x, ty * height - monitor.y);
    const result = new Graphene.Matrix();
    const s = view.scale;
    result.init_from_2d(a / s, b / s, c / s, d / s,
        (monitor.x + originX) / width, (monitor.y + originY) / height);
    return result;
}

export class TouchMapping {
    constructor(device) {
        this.device = device;
        this.original = device.device_matrix;
        this.applied = null;
    }

    update(stage, monitor, view) {
        // Yield to changes made by Mutter (hotplug, rotation, remapping).
        if (!this.device.device_matrix.equal(this.applied ?? this.original))
            return;
        const next = touchMatrix(this.original, stage, monitor, view);
        if (!next)
            return;
        this.device.device_matrix = next;
        this.applied = next;
    }

    restore() {
        if (this.applied && this.device.device_matrix.equal(this.applied))
            this.device.device_matrix = this.original;
        this.applied = null;
    }
}
