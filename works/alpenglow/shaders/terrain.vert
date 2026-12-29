layout(location=0) in float altitude;
uniform int n;
uniform float spacing;
out vec3 position;
void main(){
    vec2 p=vec2(gl_VertexID%n-n/2,gl_VertexID/n-n/2)*spacing;
    position=vec3(p.x,altitude,p.y);
    gl_Position=project(position);
}
