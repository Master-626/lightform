// A pointer handler only records a position. On the next frame, copy the
// signed ray distance from the last HDR render into a pixel pack buffer.
// Keep the corresponding projection with each fence, even across a resize.
export function makePicker({gl,create,release}) {
  const queue = [];
  const rgba = new Float32Array(4);
  let pending;

  function request(x,y) {
    if (x>=0 && x<1 && y>=0 && y<1) pending = {x,y};
  }
  function discard() {
    const {buffer,fence} = queue.shift();
    gl.deleteSync(fence);
    release(buffer);
  }
  function clear() {
    pending = null;
    while(queue.length) discard();
  }
  function poll(scene,projection) {
    const hits = [];
    while (queue.length) {
      const slot = queue[0];
      const status = gl.clientWaitSync(slot.fence,0,0);
      if (status===gl.TIMEOUT_EXPIRED) break;
      if (status===gl.WAIT_FAILED) {
        discard();
        continue;
      }
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,slot.buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,rgba);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
      discard();
      const distance = -rgba[3];
      if (!(distance>0 && distance<=180)) continue;
      const {basis,lens,eye} = slot.projection;
      const u = (2*slot.x-1)*lens[0], v = (2*slot.y-1)*lens[1];
      const scale = distance/Math.hypot(u,v,1);
      const at = i => eye[i]+scale*(basis[6+i]+u*basis[i]+v*basis[i+3]);
      hits.push([at(0),at(2),Math.max(.82,distance*.078)]);
    }
    // Coalesce a fast drag and drop stale input if all copies are in flight.
    if (pending && queue.length<3) {
      const x = Math.floor(pending.x*scene.w), y = Math.floor(pending.y*scene.h);
      const buffer = create('Buffer');
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER,16,gl.STREAM_READ);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,scene.id);
      gl.readPixels(x,y,1,1,gl.RGBA,gl.FLOAT,0);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      if (fence) queue.push({buffer,fence,projection,x:(x+.5)/scene.w,y:(y+.5)/scene.h});
      else release(buffer);
      gl.flush();
    }
    pending = null;
    return hits;
  }
  return {request,poll,clear};
}
