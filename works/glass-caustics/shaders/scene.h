// Scene dimensions in studio units. This file is read by both GLSL and the light baker.
#define WALL -2.15
#define VX -0.727
#define VZ -0.55
#define LIP 3.16
#define BANDS 14
#define INNER_EDGE .26515
#define OUTER_EDGE .26804
#define RIDGES 32.0
#define VASE 1
#define CRYSTAL 2
#define HONEY 3
#define PEARL 4
#define BEAD 5

// id, x, z, radius
#define BALLS \
    BALL(CRYSTAL,1.190,0.300,0.925) \
    BALL(HONEY,-1.720,0.928,0.561) \
    BALL(PEARL,-0.214,1.246,0.332) \
    BALL(BEAD,2.485,0.072,0.218)

// Radius squared = k + a * (height - h)^2. A change of sign of the
// last argument denotes the inner wall. The two flat bases close the shell.
#define PROFILE \
    BAND(0.000,0.160, 0.790831,-5.50,0.28404, 1.0) \
    BAND(0.160,1.820, 1.21000,-0.92,0.90000, 1.0) \
    BAND(1.820,2.190, 0.11814, 2.28757,2.190, 1.0) \
    BAND(2.190,2.570, 0.11814, 0.0,2.190, 1.0) \
    BAND(2.570,3.035, 0.11814, 0.581,2.570, 1.0) \
    BAND(3.035,3.070, 0.24127843,29.33304,3.0257897, 1.0) \
    BAND(3.070,3.105, 0.344,-37.05204,3.105, 1.0) \
    BAND(3.105,3.160, 0.344,-25.123967,3.105, 1.0) \
    BAND(0.182,0.322, 0.71643,-9.05,0.380, -1.0) \
    BAND(0.322,1.720, 0.98900,-0.907,0.90000,-1.0) \
    BAND(1.720,2.150, 0.05944, 1.729006,2.150,-1.0) \
    BAND(2.150,2.570, 0.05944, 0.0,2.150,-1.0) \
    BAND(2.570,3.132, 0.05944, 0.470,2.570,-1.0) \
    BAND(3.132,3.160, 0.207819, 68.24,3.131,-1.0)

#define KEY_X -0.952
#define KEY_Y 0.672
#define KEY_Z -0.513
#define RIM_X 0.92
#define RIM_Y 0.18
#define RIM_Z 0.91

#define CACHE_X 5.6
#define CACHE_Z 5.15
// The joint is exactly 3/8 of the way down each light map, including mips.
#define CACHE_Y 4.38

#define FLUTE 0.147
#define FLUTE_START 0.063
#define FLUTE_END 0.35
// id, refractive index, spread, extinction (red, green, blue)
#define GLASSES \
    GLASS(VASE,    1.483,0.027, 6.6,1.09,.482) \
    GLASS(CRYSTAL, 1.612,0.075, 0.312,0.123,0.074) \
    GLASS(HONEY,   1.522,0.032, 0.360,1.905,4.64) \
    GLASS(PEARL,   1.626,0.048, 0.16,0.10,0.091) \
    GLASS(BEAD,    1.536,0.032, 0.220,3.19,7.05)
