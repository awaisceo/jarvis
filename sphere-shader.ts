/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
const vs = `#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
  varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>

uniform float time;
uniform vec4 inputData;
uniform vec4 outputData;

vec3 calc( vec3 pos ) {
  vec3 dir = normalize( pos );
  float dispIn = inputData.x * inputData.y * (.5 + .5 * sin(inputData.z * dir.x + time));
  float dispOut = outputData.x * outputData.y * (.5 + .5 * sin(outputData.z * dir.y + time));
  return pos + (dispIn + dispOut) * dir;
}

void main() {
  #include <uv_vertex>
  #include <color_vertex>
  #include <morphinstance_vertex>
  #include <morphcolor_vertex>
  #include <batching_vertex>
  #include <beginnormal_vertex>
  #include <morphnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <normal_vertex>
  #include <begin_vertex>

  float inc = 0.01;
  float r = length( position );
  vec3 n = normalize( position );
  vec3 up = abs( n.y ) < 0.99 ? vec3( 0., 1., 0. ) : vec3( 1., 0., 0. );
  vec3 t1 = normalize( cross( up, n ) );
  vec3 t2 = cross( n, t1 );

  vec3 np = calc( position );
  vec3 p1 = calc( normalize( position + t1 * inc ) * r );
  vec3 p2 = calc( normalize( position + t2 * inc ) * r );

  vec3 d1 = p1 - np;
  vec3 d2 = p2 - np;
  vec3 displacedNormal = normalize( cross( d1, d2 ) );
  if ( dot( displacedNormal, n ) < 0.0 ) {
    displacedNormal = -displacedNormal;
  }

  transformedNormal = normalMatrix * displacedNormal;
  vNormal = normalize( transformedNormal );
  transformed = np;

  #include <morphtarget_vertex>
  #include <skinning_vertex>
  #include <displacementmap_vertex>
  #include <project_vertex>
  #include <logdepthbuf_vertex>
  #include <clipping_planes_vertex>
  vViewPosition = - mvPosition.xyz;
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  #include <fog_vertex>
  #ifdef USE_TRANSMISSION
    vWorldPosition = worldPosition.xyz;
  #endif
}`;

export { vs };
