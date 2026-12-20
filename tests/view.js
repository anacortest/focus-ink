import {View} from '../extension/view.js';
function check(value) {
    if (!value)
        throw Error('Viewport invariant failed');
}
for (const monitor of [{x: 1920, y: 120}, {x: 0, y: 1080}, {x: 0, y: 0}]) {
    const view = new View(1280, 720);
    view.zoom(2.5, 400, 200);
    const [x, y] = view.frame(monitor);
    check(x + (monitor.x + 400) * 2.5 === 400);
    check(y + (monitor.y + 200) * 2.5 === 200);
    check(view.point(400, 200).join() === '400,200');
    view.move(-99999, 99999);
    check(view.x === -1920 && view.y === 0);
    view.zoom(0, 0, 0);
    check(view.x === 0 && view.y === 0 && view.scale === 1);
}
print('Viewport tests passed');

import Graphene from 'gi://Graphene';
import {TouchMapping, touchMatrix} from '../extension/touch.js';

function matrix(...values) {
    const m = new Graphene.Matrix();
    m.init_from_2d(...values);
    return m;
}

const stage = {width: 3200, height: 1200};
const monitor = {x: 1920, y: 120, width: 1280, height: 720};
const v = new View(1280, 720);
v.zoom(2.5, 400, 200);
check(!touchMatrix(matrix(1, 0, 0, 1, 0, 0), stage, monitor, v));
check(!touchMatrix(matrix(.6, 0, 0, 1, 0, 0), stage, monitor, v));
for (const original of [matrix(.4, 0, 0, .6, .6, .1), matrix(0, .6, -.4, 0, 1, .1)]) {
    const device = {device_matrix: original};
    const mapping = new TouchMapping(device);
    for (const scale of [2, 1.25, 16, 3]) {
        v.zoom(scale, 500, 300);
        mapping.update(stage, monitor, v);
        const point = new Graphene.Point({x: .75, y: .25});
        const raw = original.transform_point(point);
        const mapped = device.device_matrix.transform_point(point);
        const [fx, fy] = v.frame(monitor);
        check(Math.abs(mapped.x * stage.width * scale + fx + monitor.x - raw.x * stage.width) < .01);
        check(Math.abs(mapped.y * stage.height * scale + fy + monitor.y - raw.y * stage.height) < .01);
    }
    mapping.restore();
    check(device.device_matrix.equal(original));
    mapping.update(stage, monitor, v);
    const replacement = matrix(1, 0, 0, 1, 0, 0);
    device.device_matrix = replacement;
    mapping.restore();
    check(device.device_matrix.equal(replacement));
}
print('Touch mapping tests passed');
