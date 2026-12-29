// Local coordinates run from stern (-x) to bow (+x). The fabric is a pair of
// curved, tapered grids. The hull is lofted from transverse sections.
export function makeSloop({gl,create}) {
  const data = [];
  function vertex(p, type, u, v, tangent=[0,0,0]) {
    data.push(...p, type, u, v, ...tangent);
  }
  function quad(a,b,c,d,type,u=0,v=0,dx=1,dy=1) {
    vertex(a,type,u,v); vertex(b,type,u+dx,v); vertex(c,type,u,v+dy);
    vertex(c,type,u,v+dy); vertex(b,type,u+dx,v); vertex(d,type,u+dx,v+dy);
  }
  function box(x,y,z,w,h,d,type) {
    for(const sign of [-1,1]) {
      const at = (i,j,k) => [x+i*w/2,y+j*h/2,z+k*d/2];
      quad(at(-1,-1,sign),at(1,-1,sign),at(-1,1,sign),at(1,1,sign),type);
      quad(at(-1,sign,-1),at(1,sign,-1),at(-1,sign,1),at(1,sign,1),type);
      quad(at(sign,-1,-1),at(sign,-1,1),at(sign,1,-1),at(sign,1,1),type);
    }
  }
  function spar(a,b,size,type=0) {
    if (size < .075) {
      // The vertex shader expands these centre lines after projection.
      const tangent = b.map((v,i)=>v-a[i]);
      for(const [p,side] of [[a,-1],[a,1],[b,-1],[b,-1],[a,1],[b,1]])
        vertex(p,1,side,size,tangent);
      return;
    }
    const len = Math.hypot(b[0]-a[0], b[1]-a[1]);
    const x = .5*size*(b[1]-a[1])/len, y = .5*size*(a[0]-b[0])/len;
    const at = (p,s) => [p[0]+s*x,p[1]+s*y,p[2]];
    quad(at(a,-1),at(a,1),at(b,-1),at(b,1),type);
  }

  // Keel, hull and capping rail.
  for(const side of [-1,1]) {
    function section(u, lift, width) {
      const beam = side * (1.66*Math.pow(Math.max(.0,Math.sin(Math.PI*u)),.67) + .62*(1-u));
      const freeboard = 1.05 + (u-.5)**2*1.4;
      return [-6.25 + 12.8*u + lift*(u-.5)*1.74, freeboard+lift, width*beam];
    }
    for (let i=0;i<32;i++) {
      const v=i/32, w=(i+1)/32;
      function strip(l,m,lo,hi,type) {
        quad(section(v,l,lo),section(w,l,lo),section(v,m,hi),section(w,m,hi),type);
      }
      strip(-2.3,-.32,.32,.96,0);
      strip(-.32,-.14,.96,.99,2);
      strip(-.14,.04,.99,1,0);
      strip(.04,.05,1,0,2);
    }
  }
  box(-.65,1.27,0,6.05,.66,2.23,2);
  box(-.79,1.57,0,5.29,.42,2.02,7);
  box(-.8,1.82,0,5.54,.12,2.17,2);
  for(let x=-3;x<1.7;x+=1.2) box(x,1.56,-1.05,.11,.54,.07,2);
  box(.68,8.52,0,.202,14.84,.193,0);
  box(.68,9.75,0,.11,.09,3.14,0);
  spar([.6,2.65,0],[-5.89,2.85,-1.23],.16);
  spar([-5.66,1.25,-.24],[-5.84,2.47,-.24],.086);
  quad([.68,15.6,0],[-.88,15.78,.15],[.68,16.12,0],[-.88,15.79,.15],5);
  box(.68,16.14,0,.166,.16,.166,6);

  for(const jib of [false,true]) {
    const nx=18, ny=28;
    const at=(i,j)=>{
      const u=i/nx, v=j/ny;
      const belly = Math.sin(Math.PI*u)*(1-v)**.68;
      if(jib) {
        return [6.31-5.44*v-u*4.79*(1-v)+.32*belly,
          1.58+13.1*v+u*(1-v)*1.28 - .19*belly, -(1-v)*u*.76-1.28*belly];
      }
      return [.59-u*(6.29*(1-v)+.19)-.18*belly,
        2.77+12.67*v + u*(1-v)*.21 - .14*belly,-(1-v)*u*1.24-.99*belly];
    };
    for(let j=0;j<ny;j++) for(let i=0;i<nx;i++)
      quad(at(i,j),at(i+1,j),at(i,j+1),at(i+1,j+1),jib?4:3,i/nx,j/ny,1/nx,1/ny);
  }
  spar([.65,15.86,0],[6.45,1.44,0],.059);
  spar([.62,15.86,0],[-6.12,1.44,0],.048);
  spar([.62,12.24,0],[-1.26,1,-1.88],.047);
  spar([.62,12.24,0],[2.51,1,-1.82],.046);
  spar([-5.8,2.86,-1.24],[-5.51,1,-1.28],.065);
  const vao = create('VertexArray');
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER,create('Buffer'));
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
  for(let i=0;i<3;i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);
  }
  gl.bindVertexArray(null);
  return (clear=false) => {
    if(clear) {
      gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES,0,data.length/9);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
  };
}
