// The skyline is drawn only on resize or theme change. Keep the middle clear for words.
(() => {
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');

  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dark = document.documentElement.classList.contains('dark');
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.scale(scale, scale);
    let seed = 1973;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

    const xSun = w * .805, ySun = h * .72;
    const glow = ctx.createRadialGradient(xSun,ySun,0,xSun,ySun,h * .74);
    glow.addColorStop(0, dark ? '#ffae6c23' : '#f4ae7048');
    glow.addColorStop(1, '#fbb57600');
    ctx.fillStyle = glow;
    ctx.fillRect(0,0,w,h);
    ctx.fillStyle = dark ? '#f3b398' : '#f6aa7e';
    ctx.beginPath();
    ctx.arc(xSun,ySun,Math.min(w * .055,h * .085),0,Math.PI*2);
    ctx.fill();

    function pine(x, y, height) {
      ctx.beginPath();
      ctx.moveTo(x, y-height);
      for (const side of [-1,1]) {
        for (let i=1; i<=10; i++) {
          const reach = height * (.018 + i * .013) * (.6 + random()*.6);
          ctx.lineTo(x + side*reach, y-height + i*height*.09);
          ctx.lineTo(x + side*reach*.25, y-height + (i-.6)*height*.09);
        }
        ctx.lineTo(x, y+2);
        ctx.lineTo(x, y-height);
      }
      ctx.fill();
    }

    function ridge(points, color, roughness, woods) {
      const heights = [points[0]*h];
      function divide(a, b, length, rough) {
        if (length <= 1) { heights.push(b); return; }
        const mid = (a+b)/2 + rough*(random()-.5);
        divide(a,mid,length/2,rough*.59);
        divide(mid,b,length/2,rough*.59);
      }
      for (let i=1; i<points.length; i++) {
        divide(points[i-1]*h, points[i]*h, w/(points.length-1), roughness*h);
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0,h);
      heights.forEach((y,i) => ctx.lineTo(w*i/(heights.length-1),y));
      ctx.lineTo(w,h);
      ctx.fill();
      if (woods) for (let x=0; x<w; x+=1+random()*3) {
        const y = heights[Math.round(x*(heights.length-1)/w)];
        if (y<h+2) pine(x,y,woods*(.08+Math.pow(Math.abs(2*x/w-1),4))*(.2+random()**3));
      }
    }
    const palette = dark ? ['#343f41','#3f4d4e','#344344','#283939','#172a2b'] :
      ['#ebe7db','#e1e1d6','#ced7cf','#a9bcb2','#72948b'];
    ridge([.61,.68,.79,.72,.81,.87,.82,.76,.8,.68,.58],palette[0],.09);
    ridge([.57,.77,.74,.86,.91,.87,.84,.82,.77,.69,.7],palette[1],.055);
    ridge([.67,.73,.86,.91,.94,.97,.91,.83,.85,.77,.66],palette[2],.04,14);
    ridge([.73,.83,.91,.98,1.02,1,.96,.91,.88,.86,.78],palette[3],.04,28);
    ridge([.83,.9,.98,1.04,1.08,1.06,1.04,1,.97,.93,.84],palette[4],.038,Math.min(h*.26,w*.14));
    const fade = ctx.createLinearGradient(0,h*.82,0,h);
    const paper = getComputedStyle(document.documentElement).getPropertyValue('--panel').trim();
    fade.addColorStop(0,paper+'00');
    fade.addColorStop(1,paper);
    ctx.fillStyle=fade;
    ctx.fillRect(0,h*.8,w,h*.2);
    ctx.strokeStyle=dark ? '#9caaa5' : '#8c9284';
    for (const [x,y,r] of [[.152,.52,5],[.193,.46,4],[.206,.54,3]]) {
      const a=w*x,b=h*y;
      ctx.beginPath();
      ctx.moveTo(a-r,b-r*.6);
      ctx.quadraticCurveTo(a-r*.25,b-r*.56,a,b);
      ctx.quadraticCurveTo(a+r*.4,b-r*.92,a+r,b-r);
      ctx.stroke();
    }
  }
  new ResizeObserver(draw).observe(canvas);
  new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
})();
