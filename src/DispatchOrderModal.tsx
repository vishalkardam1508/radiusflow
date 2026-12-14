import React,{useEffect,useMemo,useRef,useState} from 'react';
import L from 'leaflet';
import {MapContainer,TileLayer,Marker,Polyline,CircleMarker,Tooltip,useMap,useMapEvents} from 'react-leaflet';
import {MapPin,Search,Check,Plus,X,Navigation} from 'lucide-react';
import {Agent,DispatchOrder,Point,Stop,at,activeCount,evaluate,MATCH_METERS,meters} from './dispatch-model';
import {fetchOrderRoute,routeCanServeStops,canCreateAgent,OrderRoute} from './dispatch-routing';

type Kind='pickup'|'drop';
type Draft={customer:string;pickup:Stop;drop:Stop};
export type NewAgentDetails={name:string;role:string;avatar:string;color:string};
export const AVATARS=[['maya.svg','#f472b6'],['noah.svg','#22d3ee'],['isha.svg','#fb923c'],['leo.svg','#a3e635'],['amina.svg','#818cf8'],['sam.svg','#f87171'],['ryan.svg','#b9f56a'],['alex.svg','#60a5fa'],['daniel.svg','#c084fc'],['james.svg','#fbbf24']];
const textPoint=(p:Point)=>p.map(x=>x.toFixed(5)).join(', ');
const pin=(kind:Kind)=>L.divIcon({className:'dispatch-icon',html:`<span class="dispatch-stop" style="--agent:${kind==='pickup'?'#7ee0aa':'#ffb86b'}">${kind==='pickup'?'P':'D'}</span>`,iconSize:[30,30],iconAnchor:[15,15]});
const pinIcons={pickup:pin('pickup'),drop:pin('drop')};
const apiUrl='https://tile.openstreetmap.org/{z}/{x}/{y}.png';
function PickerMap({mode,pickup,drop,onPick,focusVersion}:{mode:Kind;pickup:Stop|null;drop:Stop|null;onPick:(kind:Kind,p:Point)=>void;focusVersion:number}){
 const map=useMap();
 useEffect(()=>{const timer=setTimeout(()=>map.invalidateSize(),80);return()=>clearTimeout(timer);},[map]);
 useEffect(()=>{const timer=setTimeout(()=>{map.invalidateSize();const points=[pickup?.point,drop?.point].filter(Boolean) as Point[];if(points.length===2)map.fitBounds(L.latLngBounds(points),{padding:[40,40],maxZoom:16});else if(points.length===1)map.setView(points[0],16);},100);return()=>clearTimeout(timer);},[focusVersion,map]);
 useMapEvents({click(e){onPick(mode,[e.latlng.lat,e.latlng.lng]);}});
 return null;
}
export default function DispatchOrderModal({agents,orders,queued,onClose,onSubmit,onNewAgent,error}:{agents:Agent[];orders:DispatchOrder[];queued?:DispatchOrder;onClose:()=>void;onSubmit:(draft:Draft,id?:string)=>void;onNewAgent:(draft:Draft,details:NewAgentDetails,plan:OrderRoute,accessConfirmed:boolean)=>void;error:string}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [customer,setCustomer]=useState(queued?.customer||'');
 const [pickup,setPickup]=useState<Stop|null>(queued?.pickup||null),[drop,setDrop]=useState<Stop|null>(queued?.drop||null);
 const [savedPickup,setSavedPickup]=useState(!!queued),[savedDrop,setSavedDrop]=useState(!!queued);
 const [mode,setMode]=useState<Kind>('pickup'),[focusVersion,setFocusVersion]=useState(0);
 const [query,setQuery]=useState({pickup:queued?.pickup.label||'',drop:queued?.drop.label||''});
 const [results,setResults]=useState<Stop[]>([]),[searchKind,setSearchKind]=useState<Kind>('pickup'),[searching,setSearching]=useState(false),[searchError,setSearchError]=useState('');
 const searchAbort=useRef<AbortController|null>(null);
 const [confirmed,setConfirmed]=useState(false),[plan,setPlan]=useState<OrderRoute|null>(null),[routing,setRouting]=useState(false),[routeError,setRouteError]=useState(''),[retry,setRetry]=useState(0);
 const [newMode,setNewMode]=useState(false),[name,setName]=useState(''),[role,setRole]=useState('Bike delivery agent'),[avatar,setAvatar]=useState(AVATARS.find(([file])=>!agents.some(a=>a.avatar===file))?.[0]||AVATARS[0][0]);
 const [exampleError,setExampleError]=useState('');
 const [approvedAccessPlan,setApprovedAccessPlan]=useState<OrderRoute|null>(null);
 const accessConfirmed=!!plan&&approvedAccessPlan===plan;
 const confirmedDraft=confirmed&&pickup&&drop?{customer:customer.trim(),pickup,drop}:null;
 const candidates=useMemo(()=>confirmed&&pickup&&drop?agents.map(a=>({a,...evaluate(a,orders,pickup.point,drop.point)})).sort((a,b)=>Number(b.eligible)-Number(a.eligible)||a.distance-b.distance):[],[confirmed,agents,orders,pickup,drop]);
 const eligible=candidates.filter(c=>c.eligible);
 const freeAvatars=AVATARS.filter(([file])=>!agents.some(a=>a.avatar===file));
 const chosenColor=AVATARS.find(x=>x[0]===avatar)?.[1]||'#f472b6';
 const nextColor=!agents.some(a=>a.color===chosenColor)?chosenColor:(AVATARS.find(x=>!agents.some(a=>a.color===x[1]))?.[1]||`hsl(${Math.round((agents.length*137.508)%360)} 80% 65%)`);
 useEffect(()=>{const el=dialog.current;el?.showModal();const prev=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{el?.close();document.body.style.overflow=prev;searchAbort.current?.abort();};},[]);
 // Road preview begins once both map locations are saved.
 useEffect(()=>{
  if(!savedPickup||!savedDrop||!pickup||!drop){setPlan(null);setRouteError('');setRouting(false);return;}
  const controller=new AbortController();setRouting(true);setPlan(null);setApprovedAccessPlan(null);setRouteError('');
  const timeout=setTimeout(()=>controller.abort(),20000);
  fetchOrderRoute(pickup.point,drop.point,controller.signal).then(p=>{if(!controller.signal.aborted)setPlan(p);}).catch(e=>{if(!controller.signal.aborted)setRouteError(e instanceof Error?e.message:'Road route unavailable.');}).finally(()=>{if(!controller.signal.aborted)setRouting(false);clearTimeout(timeout);});
  const onTimeout=()=>{if(controller.signal.aborted){setRouting(false);setRouteError('Road routing timed out. Retry or save the order unassigned.');}};
  const timeoutNotice=setTimeout(onTimeout,20100);
  return()=>{controller.abort();clearTimeout(timeout);clearTimeout(timeoutNotice);};
 },[savedPickup,savedDrop,pickup,drop,retry]);
 function edit(kind:Kind,stop:Stop,focus=false){
  setConfirmed(false);setNewMode(false);setExampleError('');setPlan(null);setResults([]);setSearchError('');searchAbort.current?.abort();setSearching(false);
  if(kind==='pickup'){setPickup(stop);setSavedPickup(false);}else{setDrop(stop);setSavedDrop(false);}
  setQuery(q=>({...q,[kind]:stop.label}));setMode(kind);if(focus)setFocusVersion(x=>x+1);
 }
 function mapPick(kind:Kind,point:Point){edit(kind,{point,label:'Map pin · '+textPoint(point)});}
 function saveStop(kind:Kind){if(kind==='pickup'&&pickup){setSavedPickup(true);setMode('drop');}if(kind==='drop'&&drop)setSavedDrop(true);setConfirmed(false);setNewMode(false);}
 async function search(kind:Kind){
  const q=query[kind].trim();if(!q)return;searchAbort.current?.abort();const ctl=new AbortController();searchAbort.current=ctl;setSearchKind(kind);setSearching(true);setResults([]);setSearchError('');setMode(kind);
  try{const response=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q='+encodeURIComponent(q+' Pune, India'),{headers:{'Accept-Language':'en'},signal:ctl.signal});if(!response.ok)throw Error();const list=await response.json();if(ctl.signal.aborted)return;setResults(list.map(x=>({point:[+x.lat,+x.lon],label:x.display_name})));if(!list.length)setSearchError('No address found. Place the pin on the map instead.');}catch{if(!ctl.signal.aborted)setSearchError('Address search unavailable. You can still place or drag a pin.');}finally{if(!ctl.signal.aborted)setSearching(false);}
 }
 function sample(){
  const a=agents.find(a=>a.route&&activeCount(orders,a.id)<3&&a.route.total-a.progress>500);if(!a?.route){setExampleError('No agent has spare capacity and enough remaining route.');return;}
  const remain=a.route.total-a.progress,p={point:at(a.route,a.progress+remain*.3),label:'Sample pickup · '+a.name},d={point:at(a.route,a.progress+remain*.65),label:'Sample drop · '+a.name};
  setPickup(p);setDrop(d);setQuery({pickup:p.label,drop:d.label});setSavedPickup(true);setSavedDrop(true);setCustomer(v=>v||'Sample customer');setFocusVersion(v=>v+1);setConfirmed(false);setNewMode(false);setExampleError('');
 }
 function field(kind:Kind){
  const stop=kind==='pickup'?pickup:drop,saved=kind==='pickup'?savedPickup:savedDrop;
  return <div className={'dispatch-location-field '+(mode===kind?'active':'')}><div className="dispatch-loc-title"><span className={'dispatch-loc-dot '+kind}>{kind==='pickup'?'P':'D'}</span><strong>{kind==='pickup'?'Pickup location':'Drop location'}</strong>{saved&&<span className="dispatch-yes"><Check size={13}/> Saved</span>}</div><div className="dispatch-search"><input aria-label={kind+' address'} value={query[kind]} onChange={e=>{setQuery(q=>({...q,[kind]:e.target.value}));if(kind==='pickup'){setPickup(null);setSavedPickup(false);}else{setDrop(null);setSavedDrop(false);}setConfirmed(false);setNewMode(false);setMode(kind);setResults([]);setSearchError('');searchAbort.current?.abort();setSearching(false);}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();search(kind);}}} placeholder={kind==='pickup'?'Enter pickup address':'Enter drop address'}/><button className="btn ghost small" disabled={searching||!query[kind].trim()} onClick={()=>search(kind)} aria-label={'Search '+kind}><Search size={16}/></button></div>
  {searchKind===kind&&results.length>0&&<div className="dispatch-address-results">{results.map((r,i)=><button className="dispatch-result" key={i} onClick={()=>{edit(kind,r,true);setResults([]);setSearchError('');}}>{r.label}</button>)}</div>}
  <div className="dispatch-location-actions"><button className="btn ghost small" onClick={()=>{setMode(kind);if(stop)setFocusVersion(v=>v+1);}}><MapPin size={14}/> Choose on map</button><button className="btn primary small" disabled={!stop||saved} onClick={()=>saveStop(kind)}>{saved?'Saved':'Save '+kind}</button></div>{stop&&<small className="dispatch-note">{textPoint(stop.point)}</small>}</div>;
 }
 return <dialog ref={dialog} className="dispatch-modal" aria-labelledby="dispatch-modal-title" onCancel={e=>{e.preventDefault();onClose();}}>
 <header className="dispatch-modal-header"><div><span className="eyebrow">Order booking</span><h2 id="dispatch-modal-title">{queued?'Assign queued order':'Create delivery order'}</h2><p>Confirm the pickup and drop pins, then choose a matching agent.</p></div><button className="btn ghost small" onClick={onClose} aria-label="Close order form"><X size={20}/></button></header>
 <div className="dispatch-modal-body"><div className="dispatch-booking-grid"><div className="dispatch-booking-fields"><label className="dispatch-customer">Customer name<input autoFocus value={customer} onChange={e=>{setCustomer(e.target.value);setConfirmed(false);setNewMode(false);}} placeholder="Enter customer name"/></label>{field('pickup')}{field('drop')}{searchError&&<p className="dispatch-warning">{searchError}</p>}<button className="btn ghost small" onClick={sample}>Use matching sample stops</button>{exampleError&&<p className="dispatch-warning">{exampleError}</p>}</div>
 <div className="dispatch-booking-map-wrap"><div className="dispatch-booking-map-head"><strong>Pickup & drop preview</strong><span>Click map or drag a pin</span></div><div className="dispatch-booking-map"><MapContainer center={[18.53,73.85]} zoom={12} scrollWheelZoom><TileLayer url={apiUrl} maxNativeZoom={19} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'/><PickerMap mode={mode} pickup={pickup} drop={drop} onPick={mapPick} focusVersion={focusVersion}/>{pickup&&<Marker position={pickup.point} icon={pinIcons.pickup} draggable eventHandlers={{dragend:e=>{const p=e.target.getLatLng();mapPick('pickup',[p.lat,p.lng]);}}}/>} {drop&&<Marker position={drop.point} icon={pinIcons.drop} draggable eventHandlers={{dragend:e=>{const p=e.target.getLatLng();mapPick('drop',[p.lat,p.lng]);}}}/>}
 {pickup&&drop&&plan&&[[pickup.point,plan.outbound[0],plan.pickupOffset,'Pickup'],[drop.point,plan.outbound[plan.outbound.length-1],plan.dropOffset,'Drop']].map(([original,road,offset,label])=>Number(offset)>MATCH_METERS&&<React.Fragment key={String(label)}><Polyline positions={[original as Point,road as Point]} pathOptions={{color:'#ffb86b',weight:2,dashArray:'4 6'}}/><CircleMarker center={road as Point} radius={6} pathOptions={{color:'#ffb86b',fillColor:'#ffb86b',fillOpacity:1}}><Tooltip>{String(label)} road access · {Math.round(Number(offset))} m from address</Tooltip></CircleMarker></React.Fragment>)}
 {pickup&&drop&&<Polyline positions={plan?plan.outbound:[pickup.point,drop.point]} pathOptions={{color:plan?'#b9f56a':'#a9b9cc',weight:4,dashArray:plan?undefined:'6 7'}}/>}</MapContainer><span className="dispatch-picker-hint">Setting {mode} point</span></div><div className="dispatch-booking-map-foot">{routing?'Loading road route…':plan?'Road route · '+(plan.dropAt/1000).toFixed(2)+' km':pickup&&drop?'Dashed line: location preview only, not a road route':'Choose pickup and drop points'}{routeError&&<><p className="dispatch-warning">{routeError}</p><button className="btn ghost small" onClick={()=>setRetry(v=>v+1)}>Retry road route</button></>}</div></div></div>
 <div className="dispatch-confirm-row"><p className="dispatch-note">Both pins must be saved and at least 30 m apart. Existing agents must pass within {MATCH_METERS} m of both stops, pickup first, without changing route.</p><button className="btn primary" disabled={!savedPickup||!savedDrop||!customer.trim()||!pickup||!drop||meters(pickup.point,drop.point)<30} onClick={()=>{setConfirmed(true);setNewMode(false);window.setTimeout(()=>document.getElementById('dispatch-recommendations')?.scrollIntoView({behavior:'smooth',block:'nearest'}),50);}}><Navigation size={16}/> Find matching agents</button></div>
 {confirmedDraft&&<section id="dispatch-recommendations" className="dispatch-recommendations"><div className="dispatch-section-head"><h3>Matching delivery agents</h3><span>{eligible.length} eligible</span></div>{eligible.length?eligible.map(c=><div className="dispatch-candidate" key={c.a.id} style={{'--agent':c.a.color} as React.CSSProperties}><div className="dispatch-person"><img src={'/assets/agents/'+c.a.avatar} alt=""/><div><strong>{c.a.name}</strong><small>{(c.distance/1000).toFixed(2)} km from pickup (straight line) · {c.count}/3 active orders</small><span className="dispatch-yes">{c.reason}</span></div></div><button className="btn primary small" onClick={()=>onSubmit(confirmedDraft,c.a.id)}>Assign order</button></div>):<div className="dispatch-no-match"><strong>No nearby delivery agent matches the remaining route.</strong><p>All current agents are unavailable, at capacity, or would need a detour. Add a new simulated delivery agent to serve this booking.</p><button className="btn primary small" onClick={()=>setNewMode(true)}><Plus size={16}/> Create delivery agent</button></div>}
 {candidates.some(c=>!c.eligible)&&<details className="dispatch-unavailable"><summary>See unavailable agents ({candidates.filter(c=>!c.eligible).length})</summary>{candidates.filter(c=>!c.eligible).map(c=><div key={c.a.id} style={{color:c.a.color}}>{c.a.name} — {c.reason}</div>)}</details>}
 {newMode&&eligible.length===0&&<div className="dispatch-new-agent"><h3>New delivery agent</h3><div className="dispatch-agent-fields"><label>Name<input value={name} onChange={e=>setName(e.target.value)} placeholder="Agent name"/></label><label>Designation<select value={role} onChange={e=>setRole(e.target.value)}>{['Bike delivery agent','Van delivery agent','Express courier','Field delivery agent','Truck delivery agent'].map(r=><option key={r}>{r}</option>)}</select></label></div><label>Choose avatar</label><div className="dispatch-avatar-options">{AVATARS.map(([file,color])=><button aria-label={'Select '+file.replace('.svg','')+' avatar'} aria-pressed={avatar===file} disabled={freeAvatars.length>0&&agents.some(a=>a.avatar===file)} title={freeAvatars.length>0&&agents.some(a=>a.avatar===file)?'Avatar already used by another agent':file.replace('.svg','')} key={file} className={avatar===file?'chosen':''} style={{'--agent':color} as React.CSSProperties} onClick={()=>setAvatar(file)}><img src={'/assets/agents/'+file} alt=""/>{avatar===file&&<Check size={14}/>}</button>)}</div><p className="dispatch-note"><i className="dispatch-color-chip" style={{background:nextColor}}/> Route and order color · starts at pickup and follows the road to drop, then returns along a road route.</p>{plan&&!routeCanServeStops(plan)&&<div className="dispatch-access"><strong>Confirm road access points</strong><p>The address pins are preserved. The simulated vehicle will use the routed access points shown on the map (orange dots and dashed connectors), not drive across buildings or off-road.</p><div className="dispatch-access-distances"><span>Pickup access <b>{Math.round(plan.pickupOffset)} m</b> from address</span><span>Drop access <b>{Math.round(plan.dropOffset)} m</b> from address</span></div><label><input type="checkbox" checked={accessConfirmed} onChange={e=>setApprovedAccessPlan(e.target.checked?plan:null)}/> Use these road access points for simulated pickup and delivery.</label><button className="btn ghost small" onClick={()=>document.querySelector('.dispatch-booking-map-wrap')?.scrollIntoView({behavior:'smooth',block:'center'})}>Review access points on map</button></div>}<button className="btn primary" disabled={!name.trim()||!canCreateAgent(plan,accessConfirmed)||routing} onClick={()=>plan&&onNewAgent(confirmedDraft,{name:name.trim(),role,avatar,color:nextColor},plan,accessConfirmed)}>Create agent & assign order</button>{!plan&&<p className="dispatch-note">A verified road route is required before creating the agent.</p>}</div>}
 <button className="btn ghost small" onClick={()=>onSubmit(confirmedDraft)}>Save unassigned</button></section>}
 {error&&<p role="status" className="dispatch-warning">{error}</p>}
 </div><footer className="dispatch-modal-footer"><button className="btn ghost" onClick={onClose}>Cancel</button><span>Simulated dispatch · no real booking or payment</span></footer></dialog>;
}
