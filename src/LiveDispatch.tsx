import React,{useEffect,useMemo,useState} from 'react';
import L from 'leaflet';
import {MapContainer,TileLayer,Marker,Polyline,Circle,Popup,useMap,useMapEvents} from 'react-leaflet';
import {MapPin,Package,Plus,Pause,Play,RefreshCw,Users,Navigation,CheckCircle2,LocateFixed} from 'lucide-react';
import {Agent,Point,Stop,DispatchOrder,makeRoute,at,activeCount,evaluate,advance,MAX_ORDERS,MATCH_METERS} from './dispatch-model';
import './dispatch.css';
import DispatchOrderModal,{NewAgentDetails} from './DispatchOrderModal';
import {OrderRoute,canCreateAgent} from './dispatch-routing';
import ryanRoute from './dispatch-routes/ryan.json';
import alexRoute from './dispatch-routes/alex.json';
import danielRoute from './dispatch-routes/daniel.json';
import jamesRoute from './dispatch-routes/james.json';
const people:Agent[]=[
 {id:'ryan',name:'Ryan Cooper',role:'Bike delivery agent',color:'#b9f56a',avatar:'ryan.svg',progress:0,waypoints:[[18.5309,73.8475],[18.5372,73.8331],[18.5195,73.8279],[18.5142,73.8428],[18.5309,73.8475]]},
 {id:'alex',name:'Alex Morgan',role:'Van delivery agent',color:'#60a5fa',avatar:'alex.svg',progress:0,waypoints:[[18.532,73.858],[18.543,73.870],[18.527,73.880],[18.513,73.866],[18.532,73.858]]},
 {id:'daniel',name:'Daniel Smith',role:'Express courier',color:'#c084fc',avatar:'daniel.svg',progress:0,waypoints:[[18.511,73.848],[18.501,73.836],[18.492,73.850],[18.505,73.863],[18.511,73.848]]},
 {id:'james',name:'James Wilson',role:'Field delivery agent',color:'#fbbf24',avatar:'james.svg',progress:0,waypoints:[[18.543,73.847],[18.558,73.839],[18.566,73.855],[18.550,73.866],[18.543,73.847]]}
];
const asset=(a:Agent)=>'/assets/agents/'+a.avatar;
const avatarIcon=(a:Agent)=>L.divIcon({className:'dispatch-icon',html:`<div class="dispatch-map-avatar" style="--agent:${a.color}"><img src="${asset(a)}" alt=""/><i></i></div>`,iconSize:[46,46],iconAnchor:[23,23]});

function stopIcon(color:string,kind:string){return L.divIcon({className:'dispatch-icon',html:`<span class="dispatch-stop" style="--agent:${color}">${kind}</span>`,iconSize:[26,26],iconAnchor:[13,13]});}
const pointText=(p:Point)=>p.map(x=>x.toFixed(5)).join(', ');
const routePoints=[ryanRoute,alexRoute,danielRoute,jamesRoute];
const INITIAL_AGENTS=people.map((a,i)=>({...a,route:makeRoute(routePoints[i] as Point[])}));
function seed(agents:Agent[]):DispatchOrder[]{
 return agents.flatMap((a,i)=>a.route?Array.from({length:[2,3,1,1][i]},(_,j)=>{
  const r=a.route!, pickupAt=r.total*(.08+j*.07),dropAt=r.total*(.20+j*.12);
  return {id:'RF-'+(1001+i*3+j),customer:['Avery','Taylor','Jordan'][j]+' · '+a.name.split(' ')[0],agentId:a.id,pickup:{point:at(r,pickupAt),label:'Pickup '+(j+1)},drop:{point:at(r,dropAt),label:'Delivery '+(j+1)},pickupAt,dropAt,status:'Assigned' as const};
 }):[]);
}
function MapFocus({agents,selected,focusKey}:{agents:Agent[];selected:string;focusKey:number}){
 const map=useMap();
 useEffect(()=>{const a=agents.find(x=>x.id===selected);const points=a?.route?.points||agents.flatMap(x=>x.route?.points||x.waypoints);if(points.length)map.fitBounds(L.latLngBounds(points).pad(.1),{padding:[24,24],maxZoom:15});},[focusKey,map,selected,agents.map(a=>a.id).join(',')]);
 return null;
}
export default function LiveDispatch(){
 const [state,setState]=useState<{agents:Agent[];orders:DispatchOrder[]}>(()=>({agents:INITIAL_AGENTS,orders:seed(INITIAL_AGENTS)}));
 const loading=false;
 const [running,setRunning]=useState(true),[speed,setSpeed]=useState(1);
 const [selected,setSelected]=useState(''),[focusKey,setFocusKey]=useState(0),[only,setOnly]=useState(false);
 const [creating,setCreating]=useState(false),[message,setMessage]=useState(''),[modalError,setModalError]=useState('');
 const [awaiting,setAwaiting]=useState('');
 const [pendingId,setPendingId]=useState('');
 const [pendingAgent,setPendingAgent]=useState<string|undefined>();
 useEffect(()=>{if(!pendingId)return;const o=state.orders.find(x=>x.id===pendingId);if(o&&o.agentId===pendingAgent){setMessage(o.agentId?'Order '+o.id+' assigned to '+state.agents.find(a=>a.id===o.agentId)?.name+'.':'Order '+o.id+' saved in the unassigned queue.');setCreating(false);setModalError('');if(o.agentId){setSelected(o.agentId);setFocusKey(v=>v+1);}}else setModalError('Availability changed while assigning. Review the matching agents and try again.');setPendingId('');},[pendingId,state.orders]);
 useEffect(()=>{if(!running||loading)return;const id=window.setInterval(()=>setState(s=>advance(s.agents,s.orders,12*speed)),100);return()=>clearInterval(id);},[running,speed,loading]);
 const {agents,orders}=state, agent=agents.find(a=>a.id===selected);
 const active=orders.filter(o=>o.agentId&&o.status!=='Delivered').length;
 const icons=useMemo(()=>Object.fromEntries(agents.map(a=>[a.id,avatarIcon(a)])),[agents.map(a=>a.id).join(',')]);
 const choose=(id:string)=>{setSelected(id);setFocusKey(x=>x+1);};
 function openOrder(id=''){setCreating(true);setMessage('');setModalError('');setAwaiting(id);}
 type Draft={customer:string;pickup:Stop;drop:Stop};
 function submit(draft:Draft,id?:string){
 const orderId=awaiting||'RF-'+crypto.randomUUID().slice(0,8).toUpperCase();setModalError('');setState(s=>{
 const a=s.agents.find(x=>x.id===id), m=a?evaluate(a,s.orders,draft.pickup.point,draft.drop.point):null;
 if(id&&!m?.eligible)return s;
 const order:DispatchOrder={id:orderId,...draft,status:id?'Assigned':'Unassigned',agentId:id,pickupAt:m?.pickupAt,dropAt:m?.dropAt};
 return {...s,orders:[...s.orders.filter(o=>o.id!==orderId),order]};
 });setPendingAgent(id);setPendingId(orderId);}
 function createAgent(draft:Draft,details:NewAgentDetails,plan:OrderRoute,accessConfirmed:boolean){
 if(!canCreateAgent(plan,accessConfirmed)){setModalError('Confirm the road access points before creating an agent.');return;}
 const pickupAccess=plan.outbound[0],dropAccess=plan.outbound[plan.outbound.length-1];
 const id='agent-'+crypto.randomUUID(),orderId=awaiting||'RF-'+crypto.randomUUID().slice(0,8).toUpperCase();
 const newAgent:Agent={id,...details,progress:0,waypoints:[pickupAccess,dropAccess,pickupAccess],route:plan.route};
 setModalError('');setState(s=>{
 if(s.agents.some(a=>evaluate(a,s.orders,draft.pickup.point,draft.drop.point).eligible))return s;
 const order:DispatchOrder={id:orderId,...draft,agentId:id,status:'Assigned',pickupAccess,dropAccess,pickupAt:0,dropAt:plan.dropAt};
 return {agents:[...s.agents,newAgent],orders:[...s.orders.filter(o=>o.id!==orderId),order]};
 });
 setPendingAgent(id);setPendingId(orderId);
 }
 const unavailable=agents.filter(a=>!a.route).length;
 return <main className="page-wrap container-fluid rf-container dispatch-page">
 <header className="dispatch-heading"><div><span className="eyebrow"><span className="eyebrow-dot"/> Dispatch control center · simulation</span><h1>Live Dispatch</h1><p>Monitor your delivery team and consolidate orders without changing their routes.</p></div><button className="btn primary" onClick={()=>openOrder()}><Plus size={18}/> Create order</button></header>
 <div className="dispatch-stats row g-3">{[{label:'Agents on route',value:agents.length-unavailable,icon:Users},{label:'Active orders',value:active,icon:Package},{label:'Available slots',value:(agents.length-unavailable)*3-active,icon:Navigation},{label:'Delivered',value:orders.filter(o=>o.status==='Delivered').length,icon:CheckCircle2}].map(k=><div className="col-6 col-lg-3" key={k.label}><div className="dispatch-stat"><k.icon size={20}/><span>{k.label}</span><strong>{loading?'—':k.value}</strong></div></div>)}</div>
 <div className="dispatch-layout">
 <aside className="dispatch-panel dispatch-agents"><div className="dispatch-section-head"><h2>Delivery agents</h2><span>{agents.length} agents</span></div><button className={'dispatch-all '+(!selected?'selected':'')} onClick={()=>choose('')}>All agents <span>Overview</span></button>
 {agents.map(a=>{const count=activeCount(orders,a.id);return <button key={a.id} onClick={()=>choose(a.id)} className={'dispatch-agent '+(selected===a.id?'selected':'')} style={{'--agent':a.color} as React.CSSProperties}><div className="dispatch-person"><img src={asset(a)} alt=""/><div><strong>{a.name}</strong><small>{a.role}</small></div><b>{count}/3</b></div><div className="dispatch-agent-meta"><span>{a.route?(running?'● On route':'Paused'):loading?'Loading route':'Route unavailable'}</span><span>{count===3?'Full':(3-count)+' slots'}</span></div><div className="dispatch-capacity"><i style={{width:count/3*100+'%'}}/></div><div className="dispatch-tags">{orders.filter(o=>o.agentId===a.id&&o.status!=='Delivered').map(o=><span key={o.id}>{o.id}</span>)}</div></button>;})}
 <p className="dispatch-note">Maximum 3 active orders per agent. Delivered orders release capacity.</p></aside>
 <section className="dispatch-panel dispatch-map-panel"><div className="dispatch-section-head dispatch-map-head"><div><h2>Fleet map · Pune</h2><span>Road routes · accelerated simulation</span></div><div className="dispatch-controls"><button className="btn ghost small" onClick={()=>setRunning(v=>!v)}>{running?<Pause size={15}/>:<Play size={15}/>} {running?'Pause':'Play'}</button><select aria-label="Simulation speed" value={speed} onChange={e=>setSpeed(+e.target.value)}><option value={1}>1×</option><option value={2}>2×</option><option value={4}>4×</option></select><button className="btn ghost small" title="Reset simulation" onClick={()=>{setState({agents:INITIAL_AGENTS,orders:seed(INITIAL_AGENTS)});setCreating(false);setSelected('');setFocusKey(x=>x+1);setMessage('');}}><RefreshCw size={15}/></button></div></div>
 <div className="dispatch-map"><MapContainer center={[18.53,73.85]} zoom={12} scrollWheelZoom>
 <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxNativeZoom={19}/>
 <MapFocus agents={agents} selected={selected} focusKey={focusKey}/>
 {agents.filter(a=>!only||!selected||a.id===selected).map(a=>a.route&&<React.Fragment key={a.id}><Polyline positions={a.route.points} pathOptions={{color:a.color,weight:selected===a.id?6:4,opacity:selected&&selected!==a.id?0.42:.9}}/><Marker position={at(a.route,a.progress)} icon={icons[a.id]} eventHandlers={{click:()=>choose(a.id)}}><Popup>{a.name}<br/>{a.role}</Popup></Marker></React.Fragment>)}
 {orders.filter(o=>o.agentId&&o.status!=='Delivered'&&(!only||!selected||o.agentId===selected)).map(o=>{const a=agents.find(x=>x.id===o.agentId)!;return <React.Fragment key={o.id}>{o.status==='Assigned'&&<><Circle center={o.pickupAccess||o.pickup.point} radius={MATCH_METERS} pathOptions={{color:a.color,fillOpacity:.06,weight:1,dashArray:'4 3'}}/><Marker position={o.pickupAccess||o.pickup.point} icon={stopIcon(a.color,'P')}><Popup>{o.id} · Pickup{ o.pickupAccess?' (road access)':''}</Popup></Marker></>}<Marker position={o.dropAccess||o.drop.point} icon={stopIcon(a.color,'D')}><Popup>{o.id} · Drop{ o.dropAccess?' (road access)':''}</Popup></Marker><Circle center={o.dropAccess||o.drop.point} radius={MATCH_METERS} pathOptions={{color:a.color,fillOpacity:.09,weight:1}}/></React.Fragment>;})}
 </MapContainer></div>
 <div className="dispatch-map-foot"><span> P = pickup · D = drop · circles = 25 m stop radius</span><label><input type="checkbox" checked={only} onChange={e=>setOnly(e.target.checked)}/> Selected route only</label></div>
 {!loading&&unavailable>0&&<div className="dispatch-warning">{unavailable} route(s) unavailable. Check the bundled route data. No invented routes are used.</div>}
 {agent&&<div className="dispatch-details" style={{'--agent':agent.color} as React.CSSProperties}><div className="dispatch-person"><img src={asset(agent)} alt=""/><div><strong>{agent.name}</strong><small>{agent.role}</small></div></div><div><small>Current coordinates</small><strong>{agent.route?pointText(at(agent.route,agent.progress)):'Unavailable'}</strong></div><div><small>Route progress</small><strong>{agent.route?Math.round(agent.progress/agent.route.total*100):0}%</strong></div><div><small>Active orders</small><strong>{activeCount(orders,agent.id)} / {MAX_ORDERS}</strong></div><button className="btn ghost small" onClick={()=>choose(agent.id)}><LocateFixed size={15}/> Focus route</button></div>}
 </section></div>
 {creating&&<DispatchOrderModal agents={agents} orders={orders} queued={orders.find(o=>o.id===awaiting)} onClose={()=>setCreating(false)} onSubmit={submit} onNewAgent={createAgent} error={modalError}/>}
 {message&&<p className="dispatch-warning" role="status">{message}</p>}
 <section className="dispatch-panel dispatch-board"><div className="dispatch-section-head"><h2>Order board</h2><span>{orders.length} total · {orders.filter(o=>o.status==='Unassigned').length} unassigned</span></div><div className="dispatch-table-wrap"><table><thead><tr><th>Order / customer</th><th>Agent</th><th>Pickup</th><th>Drop</th><th>Status</th></tr></thead><tbody>{orders.filter(o=>!selected||o.agentId===selected||o.status==='Unassigned').map(o=>{const a=agents.find(x=>x.id===o.agentId);return <tr key={o.id} style={{'--agent':a?.color||'#a9b9cc'} as React.CSSProperties}><td><strong>{o.id}</strong><small>{o.customer}</small></td><td>{a?<span className="dispatch-order-agent">{a.name}</span>:<button className="btn ghost small" onClick={()=>openOrder(o.id)}>Assign</button>}</td><td>{o.pickup.label}<small>{pointText(o.pickup.point)}</small>{o.pickupAccess&&<small>Road access: {pointText(o.pickupAccess)}</small>}</td><td>{o.drop.label}<small>{pointText(o.drop.point)}</small>{o.dropAccess&&<small>Road access: {pointText(o.dropAccess)}</small>}</td><td><span className="dispatch-status">{o.status}</span></td></tr>;})}</tbody></table></div>{!orders.length&&<p className="dispatch-note">No orders yet.</p>}</section><p className="dispatch-note">Demonstration only. The animation uses accelerated simulated travel (1× ≈ 120 m/s), not actual vehicle speed. Positions, pickups and deliveries are simulated; no live GPS feeds or proof collection occur in this dispatch page. Data resets on reload. Existing proof verification remains available in Launch demo.</p>
 </main>;
}
