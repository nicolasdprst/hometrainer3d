/** Adapt to COL's existing loader and world axes. No runtime network API required. */
export type Point = [distanceM: number, x: number, y: number, z: number, altitudeM: number, gradePct: number, lon: number, lat: number];
export type Origin = {eastingM: number; northingM: number; elevationM: number; lon: number; lat: number};
export type Route = {id: string; category: 'real'; isLoop: false; lengthM: number; origin: Origin; points: Point[]};
export type Terrain = {bbox: {west: number; south: number; east: number; north: number}; worldOrigin: Origin;
  raster: {width: number; height: number; sampleSpacingM: number; metersPerUnit: number; file: string}; ortho:{file:string}};
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const lerp = (a:number,b:number,t:number) => a+(b-a)*t;
export function sampleRoute(route:Route, requestedS:number):Point {
  const s=clamp(requestedS,0,route.lengthM), ps=route.points;
  if(s<=ps[0][0])return [...ps[0]] as Point;
  if(s>=ps[ps.length-1][0])return [...ps[ps.length-1]] as Point;
  let lo=0, hi=ps.length-1;
  while(hi-lo>1){ const mid=(lo+hi)>>1; if(ps[mid][0]<=s)lo=mid; else hi=mid; }
  const t=(s-ps[lo][0])/(ps[hi][0]-ps[lo][0]);
  return ps[lo].map((v,i)=>lerp(v,ps[hi][i],t)) as Point;
}
export function heightAtLocal(terrain:Terrain, data:DataView, x:number,z:number):number {
  const r=terrain.raster, o=terrain.worldOrigin, bb=terrain.bbox;
  const e=x+o.eastingM, n=o.northingM-z;
  // Pixel center, north-up and west-left. Callers must avoid extending this mesh outside bbox.
  const c=clamp((e-bb.west)/r.sampleSpacingM-.5,0,r.width-1);
  const row=clamp((bb.north-n)/r.sampleSpacingM-.5,0,r.height-1);
  const i=Math.floor(c),j=Math.floor(row),i1=Math.min(i+1,r.width-1),j1=Math.min(j+1,r.height-1);
  const read=(col:number,row:number)=>data.getUint16(2*(row*r.width+col),true)*r.metersPerUnit;
  return lerp(lerp(read(i,j),read(i1,j),c-i),lerp(read(i,j1),read(i1,j1),c-i),row-j)-o.elevationM;
}
export function localUV(terrain:Terrain,x:number,z:number):[number,number] {
  const {bbox:b,worldOrigin:o}=terrain;
  return [(x+o.eastingM-b.west)/(b.east-b.west),(o.northingM-z-b.south)/(b.north-b.south)];
}
export async function loadVentoux(base:string){
  const get=async(file:string)=>{const res=await fetch(`${base.replace(/\/$/,'')}/${file}`);if(!res.ok) throw Error(`Asset ${file}: ${res.status}`);return res;};
  const [route,terrain]=await Promise.all([(await get('route.json')).json() as Promise<Route>,(await get('terrain.json')).json() as Promise<Terrain>]);
  const raw=await (await get(terrain.raster.file)).arrayBuffer();
  if(raw.byteLength!==terrain.raster.width*terrain.raster.height*2)throw Error('Incorrect terrain byte length');
  return {route,terrain,heights:new DataView(raw),orthoURL:`${base.replace(/\/$/,'')}/${terrain.ortho.file}`};
}
/** Use this for point-to-point advancement. The caller handles the one-shot finish event. */
export function advanceOpenRoute(previous:number,delta:number,length:number){
  const next=clamp(previous+delta,0,length);
  return {distanceM:next, reachedFinish:previous<length&&next>=length};
}
