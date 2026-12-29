const vec3 KEY=normalize(vec3(KEY_X,KEY_Y,KEY_Z)), RIM=normalize(vec3(RIM_X,RIM_Y,RIM_Z));
vec2 octSign(vec2 v){return vec2(v.x>=0.?1.:-1.,v.y>=0.?1.:-1.);}
// Three gels on the same pair of lights. Irradiance and atmospheric fill
// are kept separate so a change of preset leaves the geometry untouched.
vec3 sun, lantern, ambient, paint, stone;
void lights(){
    sun=vec3(1.66,1.33,.92);
    lantern=vec3(.98,.643,.374);
    ambient=vec3(.067,.108,.157);
    stone=vec3(.806,.737,.644);
    paint=vec3(.586,.434,.344);
    if(uPreset==1){
        sun=vec3(1.78,.79,.38);
        lantern=vec3(1.08,.396,.207);
        ambient=vec3(.108,.060,.095);
        stone=vec3(.853,.63,.55);
        paint=vec3(.691,.428,.372);
    }else if(uPreset==2){
        sun=vec3(.323,.765,1.26);
        lantern=vec3(1.28,.56,.32);
        ambient=vec3(.017,.046,.115);
        stone=vec3(.43,.56,.68);
        paint=vec3(.204,.246,.37);
    }
}

