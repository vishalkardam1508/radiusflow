export type Point = [number, number];
export type RouteData = { points: Point[]; lengths: number[]; total: number };
export type Stop = { point: Point; label: string };
export type DispatchOrder = { id: string; customer: string; pickup: Stop; drop: Stop; agentId?: string; pickupAccess?: Point; dropAccess?: Point; pickupAt?: number; dropAt?: number; status: 'Unassigned'|'Assigned'|'Picked up'|'Delivered' };
export type Agent = { id: string; name: string; role: string; color: string; avatar: string; waypoints: Point[]; route?: RouteData; progress: number };
export const MAX_ORDERS = 3;
export const MATCH_METERS = 25;
export function meters(a: Point,b: Point) {
  const rad = Math.PI/180, dlat = (b[0]-a[0])*rad, dlng = (b[1]-a[1])*rad;
  const h = Math.sin(dlat/2)**2 + Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dlng/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1,h)));
}
export function makeRoute(points: Point[]): RouteData {
  const lengths = [0];
  for(let i=1;i<points.length;i++) lengths.push(lengths[i-1]+meters(points[i-1],points[i]));
  return {points,lengths,total:lengths[lengths.length-1]};
}
export function at(route: RouteData, distance: number): Point {
  const d=Math.max(0,Math.min(route.total,distance));
  let i=1;
  while(i<route.lengths.length-1 && route.lengths[i]<d) i++;
  const a=route.points[i-1], b=route.points[i], t=(d-route.lengths[i-1])/(route.lengths[i]-route.lengths[i-1]||1);
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}
// Return all nearby future projections (loops and overlapping roads may have more than one).
export function projections(route: RouteData, point: Point, after: number) {
  const scale=Math.cos(point[0]*Math.PI/180);
  const matches: {along:number; offset:number}[]=[];
  for(let i=1;i<route.points.length;i++){
    const a=route.points[i-1],b=route.points[i], dx=(b[1]-a[1])*scale,dy=b[0]-a[0];
    const t=Math.max(0,Math.min(1,(((point[1]-a[1])*scale)*dx+(point[0]-a[0])*dy)/(dx*dx+dy*dy||1)));
    const p:Point=[a[0]+dy*t,a[1]+(b[1]-a[1])*t], offset=meters(point,p), along=route.lengths[i-1]+t*(route.lengths[i]-route.lengths[i-1]);
    if(offset<=MATCH_METERS && along>after+12) matches.push({along,offset});
  }
  return matches.sort((a,b)=>a.along-b.along);
}
export function activeCount(orders:DispatchOrder[],id:string) {return orders.filter(o=>o.agentId===id && o.status!=='Delivered').length;}
export function evaluate(agent:Agent, orders:DispatchOrder[], pickup:Point, drop:Point){
  const count=activeCount(orders,agent.id), route=agent.route;
  const distance=route?meters(at(route,agent.progress),pickup):Infinity;
  if(!route) return {eligible:false,reason:'Route unavailable',distance,count};
  if(count>=MAX_ORDERS) return {eligible:false,reason:'Capacity full',distance,count};
  const pickups=projections(route,pickup,agent.progress), drops=projections(route,drop,agent.progress);
  for(const p of pickups){const d=drops.find(x=>x.along>p.along+30);if(d) return {eligible:true,reason:'Both stops ahead · no detour',distance,count,pickupAt:p.along,dropAt:d.along};}
  return {eligible:false,reason:!pickups.length?'Pickup not on remaining route':!drops.length?'Drop not on remaining route':'Pickup must precede drop',distance,count};
}
export function advance(agents:Agent[],orders:DispatchOrder[],step:number){
  let updated=orders;
  const next=agents.map(a=>{
    if(!a.route)return a;
    const prev=a.progress, end=Math.min(a.route.total,prev+step);
    updated=updated.map(o=>{
      if(o.agentId!==a.id||o.status==='Delivered'||o.pickupAt===undefined||o.dropAt===undefined)return o;
      if(end>=o.dropAt && (o.status==='Picked up'||end>=o.pickupAt))return {...o,status:'Delivered'};
      if(end>=o.pickupAt)return {...o,status:'Picked up'};
      return o;
    });
    // OSRM loop starts and ends at the same snapped waypoint.
    return {...a,progress:end>=a.route.total?0:end};
  });
  return {agents:next,orders:updated};
}
