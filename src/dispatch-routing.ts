import {makeRoute,meters,MATCH_METERS,type Point,type RouteData} from './dispatch-model.ts';
export type OrderRoute = {route:RouteData; outbound:Point[]; dropAt:number; pickupOffset:number; dropOffset:number};

// Assemble the two road legs from OSRM step geometry so dropAt is the
// precise distance along the same geometry the agent will actually follow.
export async function fetchOrderRoute(pickup:Point,drop:Point,signal:AbortSignal):Promise<OrderRoute>{
 if(meters(pickup,drop)<30)throw Error('Choose pickup and drop at least 30 metres apart.');
 const coord=[pickup,drop,pickup].map(p=>p[1]+','+p[0]).join(';');
 const response=await fetch('https://router.project-osrm.org/route/v1/driving/'+coord+'?overview=full&geometries=geojson&steps=true',{signal});
 if(!response.ok)throw Error('Road routing is currently unavailable.');
 const data=await response.json(), legs=data.routes?.[0]?.legs;
 if(data.code!=='Ok'||legs?.length!==2)throw Error('No road route found between these stops.');
 function points(leg:any):Point[]{
  const list:Point[]=[];
  for(const step of leg.steps||[])for(const xy of step.geometry?.coordinates||[]){
   const p:Point=[xy[1],xy[0]];
   if(!p.every(Number.isFinite))throw Error('Invalid road geometry.');
   if(!list.length||meters(list[list.length-1],p)>.01)list.push(p);
  }
  if(list.length<2)throw Error('Incomplete road geometry.');
  return list;
 }
 const outbound=points(legs[0]), back=points(legs[1]);
 if(meters(outbound[outbound.length-1],back[0])>1||meters(back[back.length-1],outbound[0])>1)throw Error('Routing service did not return a continuous closed route.');
 // Exact closure avoids a jump when the simulation restarts its circuit.
 back[0]=outbound[outbound.length-1];back[back.length-1]=outbound[0];
 const pickupOffset=meters(pickup,outbound[0]),dropOffset=meters(drop,outbound[outbound.length-1]);
 const dropAt=makeRoute(outbound).total;
 if(dropAt<30)throw Error('The road stops are too close together.');
 return {route:makeRoute([...outbound,...back.slice(1)]),outbound,dropAt,pickupOffset,dropOffset};
}
export function routeCanServeStops(plan:OrderRoute){return plan.pickupOffset<=MATCH_METERS&&plan.dropOffset<=MATCH_METERS;}

// New agents can serve a routed access point after explicit confirmation. Existing matching still uses MATCH_METERS.
export function canCreateAgent(plan:OrderRoute|null,accessConfirmed:boolean){return !!plan && (routeCanServeStops(plan)||accessConfirmed);}
