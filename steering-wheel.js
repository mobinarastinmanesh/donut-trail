// Clockwise drag steers right. Track the finger around a fixed hub, not the rotating rim.
function createSteeringWheel(hub, unlockAudio) {
    const rim=hub.querySelector('.wheel-rim');
    const limit=Math.PI*.58;
    let pointer=null, previous=0, angle=0;
    function display(value) {
        angle=Math.max(-limit,Math.min(limit,value));
        rim.style.transform='rotate('+angle+'rad)';
        hub.setAttribute('aria-valuenow',String(Math.round(angle/limit*100)));
    }
    function bearing(event) {
        const rect=hub.getBoundingClientRect();
        const x=event.clientX-rect.left-rect.width/2, y=event.clientY-rect.top-rect.height/2;
        return Math.hypot(x,y)<8 ? null : Math.atan2(y,x);
    }
    function reset(){
        const id=pointer;
        pointer=null;previous=null;display(0);
        if(id!==null && hub.hasPointerCapture(id))hub.releasePointerCapture(id);
    }
    hub.onpointerdown=event=>{
        if(pointer!==null)return;
        pointer=event.pointerId;previous=bearing(event);
        hub.setPointerCapture(pointer);unlockAudio();
    };
    hub.onpointermove=event=>{
        if(event.pointerId!==pointer)return;
        const next=bearing(event);
        if(previous!==null && next!==null)display(angle+Math.atan2(Math.sin(next-previous),Math.cos(next-previous)));
        previous=next;
    };
    hub.onpointerup=hub.onpointercancel=hub.onlostpointercapture=event=>{
        if(event.pointerId===pointer)reset();
    };
    hub.onkeydown=event=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
        event.preventDefault();event.stopPropagation();
        display(event.key==='Home'? -limit : event.key==='End'? limit : angle+(event.key==='ArrowRight'?1:-1)*limit*.25);
    };
    hub.onkeyup=event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key))reset();};
    hub.onblur=()=>{if(pointer===null)reset();};
    return {get turn(){return -angle/limit;},reset};
}
