// A layered cut-paper forest. Keep the low sun opposite the menu text.
(function () {
    var canvas = document.querySelector('.woods'), ctx = canvas.getContext('2d');
    function draw() {
        var w = canvas.width = canvas.clientWidth, h = canvas.height = canvas.clientHeight;
        if (!w || !h) return;
        var sky = ctx.createLinearGradient(0,0,0,h);
        sky.addColorStop(0,'#83afa4'); sky.addColorStop(.52,'#f2c794'); sky.addColorStop(1,'#53786a');
        ctx.fillStyle = sky; ctx.fillRect(0,0,w,h);
        ctx.fillStyle = '#ffe3a2'; ctx.beginPath(); ctx.arc(.25*w,.31*h,Math.min(w,h)*.095,0,Math.PI*2); ctx.fill();
        ['#74978a','#557f72','#335e55','#1c4641'].forEach(function(color, layer) {
            var step = Math.max(12,w/(41-layer*7));
            function ridge(x){return h*(.47+layer*.12+.05*Math.sin(x/w*7+layer*2)+.04*Math.sin(x/w*13+1));}
            ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-step,h);
            for(var x=-step;x<w+step*2;x+=step){
                var ground=ridge(x), tall=h*(.055+.027*layer)*(.8+.24*Math.cos(x/step*13.7));
                ctx.lineTo(x,ground);ctx.lineTo(x+step*.28,ground-tall*.47);
                ctx.lineTo(x+step*.16,ground-tall*.43);ctx.lineTo(x+step*.48,ground-tall);
                ctx.lineTo(x+step*.78,ground-tall*.43);ctx.lineTo(x+step*.66,ground-tall*.47);
                ctx.lineTo(x+step,ground);
            }
            ctx.lineTo(w+step,h);ctx.closePath();ctx.fill();
        });
    }
    new ResizeObserver(draw).observe(canvas); draw();
})();
