export const clamp = (n, max) => Math.max(0, Math.min(n, max));

// Coordinates are logical pixels relative to one monitor, even on mixed DPI.
export class View {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.x = this.y = 0;
        this.scale = 1;
    }

    point(x, y) {
        return [(x - this.x) / this.scale, (y - this.y) / this.scale];
    }

    move(x, y) {
        this.x = -clamp(-x, this.width * (this.scale - 1));
        this.y = -clamp(-y, this.height * (this.scale - 1));
    }

    zoom(scale, x, y) {
        const [u, v] = this.point(x, y);
        this.scale = Math.max(1, Math.min(16, scale));
        this.move(x - u * this.scale, y - v * this.scale);
    }

    frame(monitor) {
        return [this.x - monitor.x * this.scale, this.y - monitor.y * this.scale];
    }
}
