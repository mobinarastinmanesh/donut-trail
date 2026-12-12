// A touch stays on its starting DOM target even when the thumb slides off it.
// Keep its identifier until release, independently of any other finger.
function bindTrailContacts(surface, start, move, end) {
    const active = new Set();
    function finish(id) {
        if (active.delete(id)) end(id);
    }
    function onTouch(event) {
        if (event.cancelable) event.preventDefault();
        // Recover if the OS took over a gesture and its individual end was missed.
        const live = new Set(Array.from(event.touches, p => 'touch-' + p.identifier));
        for (const id of active) {
            if (typeof id === 'string' && !live.has(id)) finish(id);
        }
        for (const point of Array.from(event.changedTouches)) {
            const id = 'touch-' + point.identifier;
            if (event.type === 'touchstart') {
                active.add(id);
                start(id, point);
            } else if (event.type === 'touchmove') {
                if (active.has(id)) move(id, point);
            } else {
                finish(id);
            }
        }

    }
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
        surface.addEventListener(type, onTouch, {passive: false});
    }
    surface.addEventListener('contextmenu', event => event.preventDefault());
    surface.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch' && 'ontouchstart' in window) return;
        event.preventDefault();
        active.add(event.pointerId);
        surface.setPointerCapture(event.pointerId);
        start(event.pointerId, event);
    });
    surface.addEventListener('pointermove', event => {
        if (active.has(event.pointerId)) move(event.pointerId, event);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        surface.addEventListener(type, event => finish(event.pointerId));
    }
    return function reset() {
        for (const id of active) {
            finish(id);
            if (typeof id === 'number' && surface.hasPointerCapture(id)) surface.releasePointerCapture(id);
        }
    };
}

function createSteeringWheel(hub, unlockAudio) {
    const rim = hub.querySelector('.wheel-rim');
    const limit = Math.PI * .58;
    let driver = null, angle = 0, previous = null, slide = false, origin = 0;
    function display(value) {
        angle = Math.max(-limit, Math.min(limit, value));
        rim.style.transform = 'rotate(' + angle + 'rad)';
        hub.setAttribute('aria-valuenow', String(Math.round(angle / limit * 100)));
    }
    function position(point) {
        const rect = hub.getBoundingClientRect();
        return {x: point.clientX - rect.left - rect.width / 2,
                y: point.clientY - rect.top - rect.height / 2, radius: rect.width / 2};
    }
    const clearContacts = bindTrailContacts(hub, (id, point) => {
        if (driver !== null) return;
        driver = id;
        const {x, y, radius} = position(point);
        slide = Math.hypot(x, y) < radius * .45;
        origin = x;
        previous = Math.atan2(y, x);
        unlockAudio();
    }, (id, point) => {
        if (driver !== id) return;
        const {x, y, radius} = position(point);
        if (slide) {
            display((x - origin) / (radius * .8) * limit);
        } else {
            const next = Math.hypot(x, y) < 8 ? null : Math.atan2(y, x);
            if (previous !== null && next !== null) {
                const delta = next - previous;
                display(angle + Math.atan2(Math.sin(delta), Math.cos(delta)));
            }
            previous = next;
        }
    }, id => {
        if (driver !== id) return;
        driver = null;
        display(0);
    });
    function reset() { clearContacts(); display(0); }
    hub.onkeydown = event => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        display(event.key === 'Home' ? -limit : event.key === 'End' ? limit :
            angle + (event.key === 'ArrowRight' ? 1 : -1) * limit * .25);
    };
    hub.onkeyup = event => { if (['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) reset(); };
    hub.onblur = () => { if (driver === null) display(0); };
    return {get turn() { return -angle / limit; }, reset};
}
