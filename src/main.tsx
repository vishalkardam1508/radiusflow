import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MapContainer, TileLayer, Marker, Circle, Polyline, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './vendor/bootstrap-grid.css';
import './styles.css';
import LiveDispatch from './LiveDispatch';
import {
  ArrowLeft, ArrowRight, Camera, CheckCircle2, Coffee, Copy, Github, Image as ImageIcon,
  LocateFixed, Mail, MapPin, Menu, Navigation, Phone, PlayCircle, Route, Search,
  ShieldCheck, Sparkles, Upload, XCircle, Info, Clock3, RefreshCw, MapPinned
} from 'lucide-react';

type Coordinates = { lat: number; lng: number };
type CurrentPosition = Coordinates & { accuracy: number };
type VerificationOrder = Coordinates & { id: string; name: string; address: string; radius: number; createdAt: string };
type SearchResult = Coordinates & { label: string };
type Proof = { kind: 'image' | 'video' | 'file'; name: string; url: string; capturedAt: string; source: 'Camera' | 'Upload' };
type PreviewView = 'map' | 'blocked' | 'allowed' | 'capture' | 'selected' | 'submitting' | 'success';
import { usePreventBrowserSave } from './usePreventBrowserSave';

const STORE_KEY = 'radiusflow-demo-orders-v1';
const BRAND = {
  founder: 'Vishal Kardam',
  phone: '9027474653',
  email: 'vishalkardam1508@gmail.com',
  github: 'https://github.com/vishalkardam1508',
  coffee: 'https://buymeacoffee.com/vishalkardan1508'
};
const EARTH = 6371000;
const schoolBlue = '#7cf57f';
const orderBlue = '#69a8ff';
const icon = (bg) => L.divIcon({
  className: '',
  html: `<div style="width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:${bg};border:3px solid #fff;box-shadow:0 8px 24px rgba(0,0,0,.3);color:#fff;font-size:14px">●</div>`,
  iconSize: [32, 32],
  iconAnchor: [16, 16]
});
const centerIcon = icon('#0d1117');
const userIcon = icon('#16a34a');

function uid(): string { return Math.random().toString(36).slice(2, 10); }
function fmt(x: number): string { return Number(x).toFixed(6); }
function distance(a: Coordinates, b: Coordinates): number {
  const toRad = (x: number) => x * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}
function saveOrders(items: VerificationOrder[]): void { localStorage.setItem(STORE_KEY, JSON.stringify(items)); }
function loadOrders(): VerificationOrder[] { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch { return []; } }
function utcNow(): string { return new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC'; }

function useHashRoute(): [string, (next: string) => void] {
  const [route, setRoute] = useState(window.location.hash || '#/');
  useEffect(() => {
    const onHash = () => setRoute(window.location.hash || '#/');
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return [route, (next) => { window.location.hash = next; }];
}

function MoveMap({ center, zoom }) {
  const map = useMap();
  useEffect(() => { if (center) map.setView([center.lat, center.lng], zoom ?? map.getZoom(), { animate: true }); }, [center?.lat, center?.lng, zoom]);
  return null;
}
function FixedPicker({ onChange }) {
  const map = useMap();
  useMapEvents({
    dragend() { const c = map.getCenter(); onChange({ lat: c.lat, lng: c.lng }); }
  });
  return null;
}
function RadiusPixels({ radius, onRadiusPx }) {
  const map = useMap();
  const update = () => {
    const c = map.getCenter();
    const metersPerPixel = 40075016.686 * Math.cos(c.lat * Math.PI / 180) / Math.pow(2, map.getZoom() + 8);
    onRadiusPx(radius / metersPerPixel);
  };
  useMapEvents({ zoom: update, moveend: update, resize: update });
  useEffect(() => { update(); }, [map, radius]);
  return null;
}
function FitView({ a, b }) {
  const map = useMap();
  useEffect(() => {
    if (!a || !b) return;
    const bounds = L.latLngBounds([[a.lat, a.lng], [b.lat, b.lng]]).pad(0.35);
    map.fitBounds(bounds, { padding: [36, 36], maxZoom: 18 });
  }, [a?.lat, a?.lng, b?.lat, b?.lng]);
  return null;
}

function MapPicker({ value, onChange, radius }) {
  const [radiusPx, setRadiusPx] = useState(0);
  const center = value;
  return (
    <div className="map-card picker-map col-12 col-lg-8">
      <MapContainer center={[center.lat, center.lng]} zoom={17} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
        <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <MoveMap center={center} zoom={17} />
        <FixedPicker onChange={onChange} />
        <RadiusPixels radius={radius} onRadiusPx={setRadiusPx} />
      </MapContainer>
      <div className="fixed-picker" aria-hidden="true">
        <div className="fixed-radius" style={{ width: radiusPx * 2, height: radiusPx * 2 }} />
        <MapPin size={36} fill="#60a5fa" color="#fff" strokeWidth={2.4} />
      </div>
      <div className="map-caption">Drag the map. The center pin stays fixed, just like delivery apps.</div>
    </div>
  );
}

function VerificationMap({ order, current, routeLine }) {
  const center = order ? { lat: order.lat, lng: order.lng } : { lat: 28.6139, lng: 77.2090 };
  const inside = order && current ? distance(order, current) <= order.radius : null;
  return (
    <div className="map-card verify-map">
      <MapContainer center={[center.lat, center.lng]} zoom={17} scrollWheelZoom style={{ height: '100%', width: '100%' }}>
        <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {order && <Marker position={[order.lat, order.lng]} icon={centerIcon} />}
        {order && <Circle center={[order.lat, order.lng]} radius={order.radius} pathOptions={{ color: inside ? '#16a34a' : '#ef4444', fillColor: inside ? '#22c55e' : '#ef4444', fillOpacity: 0.16, weight: 2 }} />}
        {current && <Marker position={[current.lat, current.lng]} icon={userIcon} />}
        {routeLine?.length > 1 && <Polyline positions={routeLine} pathOptions={{ color: '#f59e0b', weight: 4 }} />}
        {order && current && <FitView a={order} b={current} />}
      </MapContainer>
      <div className="map-legend"><span className="legend-dot black"/> Delivery point <span className="legend-dot green"/> My location</div>
    </div>
  );
}

function useOrders(): [VerificationOrder[], (updater: VerificationOrder[] | ((prev: VerificationOrder[]) => VerificationOrder[])) => void] {
  const [orders, setOrders] = useState<VerificationOrder[]>(() => loadOrders());
  const update = (updater) => {
    setOrders(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      saveOrders(next);
      return next;
    });
  };
  return [orders, update];
}

async function searchPlaces(query: string): Promise<SearchResult[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&addressdetails=1&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
  if (!res.ok) throw new Error('Location search failed.');
  const data = await res.json();
  return data.map(item => ({ label: item.display_name, lat: Number(item.lat), lng: Number(item.lon) }));
}
async function getCurrentPosition(): Promise<CurrentPosition> {
  return new Promise<CurrentPosition>((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Geolocation is not supported in this browser.'));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) => reject(new Error(err.message || 'Location permission denied.')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  });
}
async function getRoute(from: Coordinates, to: Coordinates): Promise<[number, number][]> {
  const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.routes?.[0]?.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
}
function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Unable to read file.'));
    reader.readAsDataURL(file);
  });
}

function PromoRibbon() {
  return <div className="promo-ribbon"><span className="promo-dot"/><span><strong>Building a location-powered workflow?</strong> Get free product consulting.</span><a href="#/contact">Talk to us <ArrowRight size={13}/></a></div>;
}

function Header() {
  const [open, setOpen] = useState(false);
  return <div className="sticky-top"><PromoRibbon/><header className="site-header container-fluid rf-container">
    <a href="#/" className="brand" onClick={() => setOpen(false)}><img src="/assets/radiusflow-mark.svg" alt="RadiusFlow logo"/><span>radius<span className="brand-accent">flow</span></span></a>
    <button className="menu-btn" aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(v => !v)}>{open ? <XCircle size={21}/> : <Menu size={21}/>}</button>
    <nav className={open ? 'top-nav open' : 'top-nav'} aria-label="Main navigation">
      <a href="#/" onClick={() => setOpen(false)}>Overview</a><a href="#/how-it-works" onClick={() => setOpen(false)}>How it works</a><a href="#/about" onClick={() => setOpen(false)}>About</a><a href="#/contact" onClick={() => setOpen(false)}>Contact</a>
      <a href="#/dispatch" onClick={() => setOpen(false)}>Live Dispatch</a><a className="nav-cta" href="#/app" onClick={() => setOpen(false)}>Launch demo <ArrowRight size={15}/></a>
    </nav>
  </header></div>;
}

const SAMPLE_DESTINATION = {lat:28.6139,lng:77.2090};
const SAMPLE_ROUTE = [
  {lat:28.6109,lng:77.2068},{lat:28.6114,lng:77.2075},{lat:28.6119,lng:77.2075},
  {lat:28.61225,lng:77.2080},{lat:28.6126,lng:77.2084},{lat:28.61315,lng:77.2085},
  {lat:28.61335,lng:77.20885},{lat:28.61362,lng:77.20905},{lat:28.61388,lng:77.2090}
];
const PREVIEW_STEPS = [
  {title:'Order created',detail:'Customer delivery address and a 75 m verification area are ready.',status:'Order assigned',style:'neutral',pos:0,view:'map'},
  {title:'Delivery partner on the way',detail:'Ryan follows the route toward the customer location.',status:'En route',style:'neutral',pos:2,view:'map'},
  {title:'Attempts to capture proof',detail:'Ryan opens proof capture before reaching the permitted area.',status:'Outside allowed radius',style:'bad',pos:4,view:'blocked'},
  {title:'Proof capture blocked',detail:'The app detects Ryan outside the zone. Capture and upload remain locked.',status:'Capture blocked',style:'bad',pos:4,view:'blocked'},
  {title:'Moves into the delivery zone',detail:'Ryan follows the route until he enters the 75 m boundary.',status:'Approaching destination',style:'bad',pos:6,view:'map'},
  {title:'Location verified',detail:'Ryan is inside the allowed radius. Proof capture is now available.',status:'Inside allowed radius',style:'good',pos:8,view:'allowed'},
  {title:'Opens proof capture',detail:'The camera and upload options are enabled after location verification.',status:'Capture enabled',style:'good',pos:8,view:'capture'},
  {title:'Photo selected',detail:'The sample delivery photo is ready for review before submitting.',status:'Proof ready',style:'good',pos:8,view:'selected'},
  {title:'Submitting verification',detail:'RadiusFlow records the simulated proof and completion state.',status:'Submitting proof',style:'good',pos:8,view:'submitting'},
  {title:'Order verification complete',detail:'The sample proof has been submitted successfully.',status:'Verified · Completed',style:'good',pos:8,view:'success'}
];
const sampleDestinationIcon = L.divIcon({className:'preview-marker-wrap',html:'<div class="preview-destination-pin">⌖</div>',iconSize:[40,40],iconAnchor:[20,20]});
const sampleRiderIcon = L.divIcon({className:'preview-marker-wrap',html:'<div class="preview-driver-pin">🛵</div>',iconSize:[40,40],iconAnchor:[20,20]});
const samplePickupIcon = L.divIcon({className:'preview-marker-wrap',html:'<div class="preview-pickup-pin"><span>START</span><b>📦</b></div>',iconSize:[52,54],iconAnchor:[26,44]});
const samplePartnerIcon = L.divIcon({className:'preview-marker-wrap',html:'<div class="preview-partner-pin"><span>RYAN</span><b>RK</b></div>',iconSize:[52,54],iconAnchor:[26,44]});
function PreviewPhoto(){return <div className="preview-photo-art" aria-label="Illustrated delivery package proof"><div className="preview-photo-wall"/><div className="preview-photo-package"><span>RF</span></div><div className="preview-photo-ground"/><span className="preview-photo-tag">Sample delivery photo</span></div>}
function PreviewCaptureScreen({view}){
  if(view==='map') return null;
  const blocked=view==='blocked';const finished=view==='success';
  return <div className={'preview-screen '+(blocked?'is-blocked':'')} aria-live="polite">
    <div className="preview-screen-top"><span><Camera size={15}/> Proof capture</span><span className={'preview-screen-badge '+(blocked?'error':'ok')}>{blocked?'Outside zone':finished?'Completed':'Location verified'}</span></div>
    {blocked?<div className="preview-screen-body"><div className="preview-screen-symbol error"><XCircle size={32}/></div><strong>Capture unavailable</strong><p>You are outside the 75 m verification radius. Move closer to the destination to capture or upload proof.</p><div className="preview-disabled-actions"><span><Camera size={14}/> Take photo</span><span><Upload size={14}/> Upload file</span></div></div>:
    view==='allowed'?<div className="preview-screen-body"><div className="preview-screen-symbol"><CheckCircle2 size={32}/></div><strong>You are at the delivery location</strong><p>Location check passed. Capture or upload your delivery proof.</p><div className="preview-enabled-actions"><span><Camera size={14}/> Capture photo</span><span><Upload size={14}/> Upload</span></div></div>:
    view==='capture'?<div className="preview-screen-body"><div className="preview-camera-scene"><div className="preview-camera-frame"><PreviewPhoto/></div><span className="preview-shutter"><Camera size={24}/></span></div><strong>Camera ready</strong><p>Capture a delivery photo or choose an existing file.</p></div>:
    <div className="preview-screen-body"><PreviewPhoto/><strong>{view==='selected'?'Review delivery photo':view==='submitting'?'Submitting proof…':'Verification successful'}</strong><p>{view==='selected'?'Photo selected · Ready to submit':view==='submitting'?'Linking proof to the verified location…':'Order #RF-2048 completed with proof.'}</p><div className={'preview-submit-button '+(finished?'complete':'')}>{view==='selected'?'Submit proof':view==='submitting'?'Submitting…':'✓ Proof submitted'}</div></div>}
  </div>;
}
// The hero preview is one continuous, time-driven simulation; it does not request GPS.
// Unlike the real demo, the animated route and proof UI are deliberately sample data.
const PREVIEW_DURATION = 39000;
const ROUTE_LENGTHS = SAMPLE_ROUTE.slice(1).map((point, index) => distance(SAMPLE_ROUTE[index], point));
const ROUTE_TOTAL = ROUTE_LENGTHS.reduce((sum, segment) => sum + segment, 0);
function pointOnRoute(fraction: number) {
  let remaining = Math.max(0, Math.min(1, fraction)) * ROUTE_TOTAL;
  for (let i = 0; i < ROUTE_LENGTHS.length; i++) {
    if (remaining <= ROUTE_LENGTHS[i] || i === ROUTE_LENGTHS.length - 1) {
      const t = Math.min(1, remaining / ROUTE_LENGTHS[i]);
      const start = SAMPLE_ROUTE[i], end = SAMPLE_ROUTE[i + 1];
      return {lat: start.lat + (end.lat - start.lat) * t, lng: start.lng + (end.lng - start.lng) * t, index: i, t};
    }
    remaining -= ROUTE_LENGTHS[i];
  }
  return {...SAMPLE_ROUTE[SAMPLE_ROUTE.length - 1], index: SAMPLE_ROUTE.length - 2, t: 1};
}
function PreviewFitMap() {
  const map = useMap();
  useEffect(() => {
    map.fitBounds(L.latLngBounds(SAMPLE_ROUTE.map(p => [p.lat, p.lng])).pad(.24), {animate:false, padding:[26,26]});
    const resize = window.setTimeout(() => map.invalidateSize(false), 120);
    return () => window.clearTimeout(resize);
  }, [map]);
  return null;
}
function ProductPreview() {
  const [elapsed, setElapsed] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(true);
  const [manualCapture, setManualCapture] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const elapsedRef = useRef(0);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {threshold:.12});
    if(containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!playing || !visible || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    let frame, lastTime = 0, lastPaint = 0;
    const animate = (time) => {
      if (lastTime) elapsedRef.current = (elapsedRef.current + Math.min(90, time - lastTime)) % PREVIEW_DURATION;
      lastTime = time;
      if (time - lastPaint > 45) {
        setElapsed(elapsedRef.current);
        lastPaint = time;
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [playing,visible]);
  // Pause outside the zone for the first capture attempt, then drive into the boundary.
  const travelFraction = elapsed < 8000 ? .44 * elapsed/8000
    : elapsed < 15000 ? .44
    : elapsed < 25000 ? .44 + .56 * (elapsed-15000)/10000
    : 1;
  const rider = pointOnRoute(travelFraction);
  const traveled: [number, number][] = [...SAMPLE_ROUTE.slice(0, rider.index + 1).map(p=>[p.lat,p.lng] as [number,number]), [rider.lat,rider.lng]];
  const inside = distance(rider, SAMPLE_DESTINATION) <= 75;
  const finished = elapsed >= 36000;
  const phase = elapsed < 2400 ? 'assigned' : elapsed < 8000 ? 'driving' : elapsed < 10500 ? 'attempt'
    : elapsed < 15000 ? 'blocked' : elapsed < 25000 ? 'drivingAgain' : elapsed < 28000 ? 'allowed'
    : elapsed < 31000 ? 'camera' : elapsed < 35000 ? 'photo' : elapsed < 36000 ? 'submitting' : 'success';
  const overlay = manualCapture || (['attempt','blocked','allowed','camera','photo','submitting','success'].includes(phase) ? phase : null);
  const captureInProgress = ['attempt','blocked','allowed','camera','photo','submitting','success'].includes(overlay || '');
  const captureIsBlocked = overlay === 'attempt' || overlay === 'blocked';
  const status = finished ? 'Order verified' : inside ? 'Inside allowed radius' : 'Outside allowed radius';
  const statusDetail = phase === 'drivingAgain' ? 'Driver returning to the destination' : phase === 'driving' ? 'Delivery partner moving on the route' : phase === 'assigned' ? 'Order assigned · Driver starting' : inside ? 'Proof capture available' : 'Proof capture locked';
  const handleReplay = () => { elapsedRef.current = 0; setElapsed(0); setManualCapture(null); setPlaying(true); };
  return <div className="product-preview live-delivery-preview" ref={containerRef} aria-label="Auto-playing delivery route map with animated driver, radius check, and proof capture">
    <div className="preview-toolbar"><div className="preview-toolbar-left"><span className="preview-window-icon"><MapPinned size={17}/></span><div><strong>Live delivery scenario</strong><small>Follow the vehicle and verification boundary</small></div></div><span className="preview-live"><span/> AUTO-PLAYING DEMO</span></div>
    <div className="preview-order-strip"><div className="preview-customer-avatar" aria-hidden="true">AM</div><div className="preview-order-title"><small>ACTIVE SAMPLE ORDER <span>#RF-2048</span></small><strong>Delivery to Alex Morgan</strong><span>Destination marked on map · Allowed radius 75 m</span></div><div className="preview-order-tag"><span/> {finished?'Completed':'In progress'}</div></div>
    <div className="preview-map preview-real-map continuous-map">
      <MapContainer center={[28.6129,77.2082]} zoom={16} dragging={false} zoomControl={false} scrollWheelZoom={false} doubleClickZoom={false} touchZoom={false} keyboard={false} attributionControl={true} style={{height:'100%',width:'100%'}}>
        <TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <PreviewFitMap/>
        <Polyline positions={SAMPLE_ROUTE.map(p=>[p.lat,p.lng])} pathOptions={{color:'#0b1c2a',weight:15,opacity:.92,lineCap:'round',lineJoin:'round'}}/>
        <Polyline positions={SAMPLE_ROUTE.map(p=>[p.lat,p.lng])} pathOptions={{color:'#4e9eff',weight:7,opacity:1,dashArray:'12 8',lineCap:'round',lineJoin:'round'}}/>
        <Polyline positions={traveled} pathOptions={{color:'#b9f56a',weight:8,opacity:1,lineCap:'round',lineJoin:'round'}}/>
        <Circle center={[SAMPLE_DESTINATION.lat,SAMPLE_DESTINATION.lng]} radius={75} pathOptions={{color:inside?'#00df7e':'#ff304e',fillColor:inside?'#03d779':'#ff3454',fillOpacity: .22,weight:5,dashArray:'10 5'}}/>
        <Marker position={[SAMPLE_ROUTE[0].lat,SAMPLE_ROUTE[0].lng]} icon={samplePickupIcon}/>
        <Marker position={[SAMPLE_DESTINATION.lat,SAMPLE_DESTINATION.lng]} icon={sampleDestinationIcon}/>
        <Marker position={[rider.lat,rider.lng]} icon={captureInProgress ? samplePartnerIcon : sampleRiderIcon} zIndexOffset={1000}/>
      </MapContainer>
      {captureInProgress && <div className={'preview-map-tint '+(captureIsBlocked ? 'tint-red' : 'tint-green')} aria-hidden="true"/>}
      {captureInProgress && <div className={'preview-capture-caption '+(captureIsBlocked ? 'caption-red' : 'caption-green')}><span className="capture-avatar">RK</span><div><strong>{captureIsBlocked ? 'Ryan is trying to capture proof' : 'Ryan is capturing delivery proof'}</strong><small>{captureIsBlocked ? 'Outside delivery radius · Capture unavailable' : 'Inside delivery radius · Capture allowed'}</small></div></div>}
      <div className="preview-map-top"><span><Route size={13}/> Route to order destination</span><span className={inside?'zone-good':'zone-bad'}>{inside?'● Inside 75 m zone':'● Outside 75 m zone'}</span></div>
      <div className="map-live-legend"><span><i className="route-key"/> Pickup → destination</span><span><i className="done-key"/> Vehicle traveled</span><span><i className={inside?'zone-key green':'zone-key'}/> 75 m boundary</span></div>
      {overlay && <div className={'live-proof-panel '+(['attempt','blocked'].includes(overlay)?'proof-blocked':'proof-allowed')} role="status" aria-live="polite">
        <div className="live-proof-heading"><span><Camera size={15}/> DELIVERY PROOF</span><button type="button" aria-label="Close sample proof panel" onClick={()=>setManualCapture('closed')}><XCircle size={16}/></button></div>
        {['attempt','blocked'].includes(overlay) ? <><div className="live-proof-state bad"><XCircle size={24}/><strong>Capture blocked</strong></div><p>Ryan tried to capture a photo outside the 75 m delivery zone. Move inside the circle and try again.</p><div className="live-proof-locked"><Camera size={14}/> Capture photo · Unavailable</div></> :
        overlay==='allowed' ? <><div className="live-proof-state good"><CheckCircle2 size={23}/><strong>Location verified</strong></div><p>The delivery partner is inside the green boundary.</p><div className="live-proof-ready"><Camera size={14}/> Capture photo <Upload size={14}/> Upload</div></> :
        overlay==='camera' ? <><strong className="live-proof-title">Camera preview</strong><PreviewPhoto/><div className="live-proof-ready"><Camera size={14}/> Taking delivery photo…</div></> :
        overlay==='photo' ? <><strong className="live-proof-title">Review captured photo</strong><PreviewPhoto/><div className="live-proof-ready"><CheckCircle2 size={14}/> Submit proof</div></> :
        overlay==='submitting' ? <><div className="live-proof-state good"><Upload size={24}/><strong>Submitting proof…</strong></div><p>Attaching the photo to order #RF-2048.</p></> :
        overlay==='success' ? <><div className="live-proof-state good"><CheckCircle2 size={26}/><strong>Proof submitted</strong></div><p>Delivery verification completed successfully.</p></> : null}
      </div>}
    </div>
    <div className="preview-agent-strip"><div className="agent-avatar">RK<span/></div><div><strong>Ryan K. · Delivery partner</strong><small>{statusDetail}</small></div><div className={'preview-verification-state '+(inside?'good':'bad')}>{status}</div></div>
    <div className="live-preview-bottom"><div className="live-progress-track" aria-label="Playback progress"><div style={{width:(elapsed/PREVIEW_DURATION*100)+'%'}}/></div><div className="preview-controls"><button type="button" className="preview-play" onClick={()=>{setPlaying(v=>!v);setManualCapture(null)}}>{playing?'Ⅱ Pause animation':'▶ Resume animation'}</button><button type="button" className="preview-play" onClick={handleReplay}><RefreshCw size={12}/> Replay</button><span>Sample route and proof · Not actual GPS</span><a href="#/app">Try real demo <ArrowRight size={14}/></a></div></div>
  </div>;
}

function Hero() {
  return <section className="hero-section row gx-xl-5 gy-4 align-items-center"><div className="hero-copy col-12 col-xl-5"><div className="eyebrow"><span className="eyebrow-dot"/> LOCATION-FIRST PROOF VERIFICATION</div>
    <h1>Proof of delivery starts with <em>proof of presence.</em></h1>
    <p>Set a delivery location, define its allowed radius, and check presence before a field partner captures proof. Experience the workflow in RadiusFlow.</p>
    <div className="hero-actions"><a href="#/app" className="btn primary"><PlayCircle size={18}/> Try interactive demo <ArrowRight size={16}/></a><a href="#/how-it-works" className="btn ghost">See how it works</a></div>
    <div className="hero-tags"><span><ShieldCheck size={15}/> Radius-based verification</span><span><Camera size={15}/> Location-gated proof</span><span><Navigation size={15}/> Route guidance</span></div>
    <p className="hero-disclaimer">Free browser-based demo · No account needed</p>
  </div><div className="hero-preview-column col-12 col-xl-7"><ProductPreview/></div></section>;
}

function SectionHeading({eyebrow,title,description}) { return <div className="section-heading"><span className="section-kicker">{eyebrow}</span><h2>{title}</h2><p>{description}</p></div>; }
function FeatureGrid() {
  const items: [string, string, typeof MapPinned][] = [
    ['Location boundaries', 'Set a destination and choose a verification radius from 10 to 200 metres.', MapPinned],
    ['On-site verification', 'Compare the browser-reported location with the saved destination.', LocateFixed],
    ['Route guidance', 'When outside the zone, show a route toward the assigned location.', Route],
    ['Photo and file proof', 'Enable local proof capture or upload after a successful radius check.', Camera],
  ];
  return <section className="features-section"><SectionHeading eyebrow="BUILT FOR THE MOMENT THAT MATTERS" title="Verify the location before accepting the proof." description="Everything you need to explore a straightforward, location-aware completion workflow."/><div className="feature-grid row g-3">{items.map(([title,text,Icon],i)=><div className="col-12 col-md-6 col-xl-3" key={title}><div className="feature-card card-dark"><span className="feature-index">0{i+1}</span><div className="feature-icon"><Icon size={22}/></div><h3>{title}</h3><p>{text}</p></div></div>)}</div></section>;
}

function AboutPage() {
  return (
    <main className="page-wrap container-fluid rf-container">
      <section className="page-hero compact row gy-3">
        <div>
          <div className="eyebrow"><Info size={14}/> About RadiusFlow</div>
          <h1>Location verification, made easy to explore.</h1>
          <p>Many teams need proof that a person was actually present at a required location before they submit an image, a task completion, or an order confirmation. RadiusFlow demonstrates that idea in a clean, friendly, product-style experience.</p>
        </div>
        <img className="side-image" src="/assets/social-preview.jpg" alt="RadiusFlow interface preview"/>
      </section>
      <section className="two-col card-dark about-story row g-4">
        <div>
          <h2>The problem we are solving</h2>
          <p>Instead of blindly accepting screenshots or uploads, check the user’s current location against a selected delivery point or service area. If they are inside the allowed radius, allow proof capture. If they are outside, clearly show that they need to move closer.</p>
          <p>This approach is useful for delivery, store visits, attendance, field work, service calls, and location-based verification flows.</p>
        </div>
        <div>
          <h2>A familiar, map-first experience</h2>
          <ul className="bullets">
            <li>Like Zepto and Swiggy, users interact with a familiar map-first flow.</li>
            <li>Like Magicpin-style verification, the location matters before the action is completed.</li>
            <li>The UI stays simple so non-technical users can understand what is happening.</li>
          </ul>
        </div>
      </section>
    </main>
  );
}

function HowItWorksPage() {
  const steps: [string, string, typeof MapPinned][] = [
    ['Create order or location', 'Set the delivery point or service point, choose the allowed radius, and save it locally in the browser.', MapPinned],
    ['Check my location', 'Ask browser permission for the current position and compare it with the saved location.', LocateFixed],
    ['See inside or outside', 'If the user is outside the radius, show a red boundary and optional route guidance. If inside, show green and continue.', Route],
    ['Capture proof', 'Open the camera or upload a file, then preview it with current latitude, longitude, and UTC time.', Camera],
  ];
  return (
    <main className="page-wrap container-fluid rf-container">
      <section className="page-hero compact row gy-3">
        <div>
          <div className="eyebrow"><Sparkles size={14}/> How it works</div>
          <h1>From destination setup to location proof.</h1>
          <p>This version is frontend-only. There is no backend storage and no permanent saving of proofs. That makes it ideal for a fast product demo or a Vercel deployment.</p>
        </div>
      </section>
      <section className="steps-grid large row g-3">{steps.map(([title,text,Icon],i)=><div className="col-12 col-md-6 col-xl-3" key={title}><div className="step-card card-dark"><span className="step-num">0{i+1}</span><Icon size={24}/><h3>{title}</h3><p>{text}</p></div></div>)}</section>
    </main>
  );
}

function ContactPage() {
  return (
    <main className="page-wrap container-fluid rf-container">
      <section className="page-hero compact row gy-3">
        <div>
          <div className="eyebrow"><Phone size={14}/> Contact us</div>
          <h1>Get free consulting for your location-based product.</h1>
          <p>If you want a custom version of RadiusFlow, a location-aware workflow, or help in shaping your geo-fencing product idea, get in touch directly.</p>
        </div>
      </section>
      <section className="contact-grid row g-4">
        <div className="card-dark founder-box col-12 col-lg-6">
          <h2>{BRAND.founder}</h2>
          <p>Founder · Product concept, UI thinking, and demo consulting.</p>
          <a href={`tel:${BRAND.phone}`}><Phone size={16}/>{BRAND.phone}</a>
          <a href={`mailto:${BRAND.email}`}><Mail size={16}/>{BRAND.email}</a>
          <a href={BRAND.github} target="_blank" rel="noreferrer"><Github size={16}/>vishalkardam1508</a>
          <a href={BRAND.coffee} target="_blank" rel="noreferrer" className="coffee-link"><Coffee size={16}/>Buy me a coffee</a>
        </div>
        <div className="card-dark support-box col-12 col-lg-6">
          <img src="/assets/geofence-city.webp" alt="RadiusFlow art"/>
          <h3>Need help turning this into a real product?</h3>
          <p>For production use, we can later add a backend, secure uploads, public share links, and stronger verification logic. But for now, this demo is intentionally simple and fast.</p>
        </div>
      </section>
    </main>
  );
}

function LandingPage() {
  const useCases: [string, string, typeof MapPinned][] = [
    ['Delivery & fulfillment','Check presence at a delivery point before proof is recorded.',Navigation],
    ['Field service','Guide on-site personnel through a location-based completion flow.',MapPin],
    ['Inspections & visits','Explore how field-visit evidence can be gated by an allowed zone.',ShieldCheck],
  ];
  return <main className="page-wrap container-fluid rf-container landing">
    <Hero/>
    <div className="credibility-strip"><span>ONE SIMPLE WORKFLOW</span><strong>Set location</strong><ArrowRight size={15}/><strong>Check radius</strong><ArrowRight size={15}/><strong>Capture proof</strong><ArrowRight size={15}/><strong>Review result</strong></div>
    <FeatureGrid/>
    <section className="story-section row g-4 align-items-center"><div className="story-image col-12 col-lg-6"><img src="/assets/geofence-city.webp" alt="Existing RadiusFlow geofencing city illustration"/><div className="story-image-note"><ShieldCheck size={16}/> Boundary-aware verification</div></div><div className="story-copy col-12 col-lg-6"><span className="section-kicker">SIMPLE BY DESIGN</span><h2>Know where the task happens—not just when it ends.</h2><p>Location-based verification adds an extra check to delivery and field workflows. Create a destination, check the device's reported position, and only then enable proof capture.</p><div className="story-points"><span><CheckCircle2 size={17}/> Clear inside/outside boundary feedback</span><span><CheckCircle2 size={17}/> Familiar, map-first experience</span><span><CheckCircle2 size={17}/> Frontend-only demo to explore the concept</span></div><a href="#/how-it-works" className="text-link">Explore the workflow <ArrowRight size={16}/></a></div></section>
    <section className="usecases-section"><SectionHeading eyebrow="REAL-WORLD APPLICATIONS" title="One approach. Different field workflows." description="Explore scenarios where confirming the reported location before accepting proof can be useful."/><div className="usecase-grid row g-3">{useCases.map(([title,text,Icon])=><div className="col-12 col-md-4" key={title}><div className="usecase-card"><Icon size={23}/><h3>{title}</h3><p>{text}</p></div></div>)}</div></section>
    <section className="demo-cta row g-4 align-items-center"><div className="col-12 col-lg-6"><span className="section-kicker">TRY RADIUSFLOW YOURSELF</span><h2>From location setup to proof capture. Try the real workflow.</h2><p>The live demo works in your browser, with real map interaction and permission-based location checks. No signup required.</p><a className="btn primary" href="#/app">Launch free demo <ArrowRight size={17}/></a></div><img className="col-12 col-lg-6" src="/assets/social-preview.jpg" alt="Existing RadiusFlow product social preview artwork"/></section>
    <section className="consult-section"><div><span className="section-kicker">FREE CONSULTING</span><h2>Have a location-based product idea?</h2><p>Discuss your use case, verification workflow, or custom product requirements in a free initial consultation.</p></div><a className="btn primary" href="#/contact">Get free consultation <ArrowRight size={17}/></a></section>
  </main>;
}

function PermissionNote() {
  return <div className="note-box"><Info size={15}/> Use <strong>Check my location</strong> to request permission only when needed. On phones, location and camera work best on HTTPS.</div>;
}

function AppDemo() {
  const [orders, setOrders] = useOrders();
  const [screen, setScreen] = useState('list');
  const [editing, setEditing] = useState<VerificationOrder | null>(null);
  const [name, setName] = useState('');
  const [radius, setRadius] = useState(20);
  const [pin, setPin] = useState<Coordinates | null>(null);
  const [address, setAddress] = useState('');
  const [locationLoading,setLocationLoading] = useState(false);
  const searchRef=useRef<number>(0);
  const searchCache=useRef(new Map<string, SearchResult[]>());
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState<VerificationOrder | null>(null);
  const [current, setCurrent] = useState<CurrentPosition | null>(null);
  const [routeLine, setRouteLine] = useState<[number, number][]>([]);
  const [locating, setLocating] = useState(false);
  const [proof, setProof] = useState<Proof | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => () => stopCamera(), []);

  const inside = selected && current ? distance(selected, current) <= selected.radius : false;
  const distanceMeters = selected && current ? distance(selected, current) : null;

  function resetCreate() {
    setEditing(null); setName(''); setRadius(20); setPin(null); setAddress(''); setResults([]); setSearch(''); setMessage('');
  }
  function openCreate() { resetCreate(); setScreen('create'); }
  function openOrder(order: VerificationOrder) { stopCamera(); setSelected(order); setCurrent(null); setProof(null); setRouteLine([]); setMessage(''); setScreen('detail'); }
  function saveOrder() {
    if (!name.trim()) return setMessage('Please enter a location or order name.');
    if (!pin) return setMessage('Choose a search result or allow your browser to use your current location first.');
    const entry = { id: editing?.id || uid(), name: name.trim(), lat: pin.lat, lng: pin.lng, address:address || 'Map-selected location', radius, createdAt: utcNow() };
    if (editing) setOrders(prev => prev.map(x => x.id === editing.id ? entry : x));
    else setOrders(prev => [entry, ...prev]);
    setMessage('Order saved in your browser.');
    setScreen('list');
  }
  useEffect(() => {
    if(screen!=='create') return;
    if(search && address && search===address){setResults([]);setSearching(false);return;}
    const query=search.trim();
    const requestId=++searchRef.current;
    if(query.length<3){setResults([]);setSearching(false);return;}
    const timer=setTimeout(async()=>{
      setSearching(true);
      try {
        const key=query.toLowerCase();
        const places=searchCache.current.has(key)?searchCache.current.get(key):await searchPlaces(query);
        if(!searchCache.current.has(key)) searchCache.current.set(key,places);
        if(requestId===searchRef.current){setResults(places);setMessage(places.length?'':'No matching addresses found. Try a more specific location.');}
      }catch(err){if(requestId===searchRef.current){setResults([]);setMessage(err.message);}}
      finally{if(requestId===searchRef.current)setSearching(false);}
    },1100);
    return()=>clearTimeout(timer);
  },[search,screen,address]);
  function chooseSearchPlace(r: SearchResult){
    searchRef.current++;
    setPin({lat:r.lat,lng:r.lng});setAddress(r.label);setSearch(r.label);setResults([]);setMessage('Address selected. Adjust the pin on the map if needed.');
  }
  async function useCurrentForPin() {
    setLocationLoading(true);
    try {setMessage('Requesting device location permission...');const me=await getCurrentPosition();setPin(me);setAddress('Current device location');setSearch('');setResults([]);setMessage('Device location selected. You can adjust the pin on the map.');}
    catch(err){setMessage(err.message+' You may also search for a destination address.');}
    finally{setLocationLoading(false);}
  }
  function mapPinChanged(next: Coordinates){setPin(prev=>prev&&Math.abs(prev.lat-next.lat)<0.0000001&&Math.abs(prev.lng-next.lng)<0.0000001?prev:next);setAddress('Custom map position');}
  async function checkLocation() {
    if (!selected) return;
    setLocating(true); setMessage('Checking current location...');
    try {
      const me = await getCurrentPosition();
      setCurrent(me);
      if (distance(selected, me) > selected.radius) {
        setMessage('You are outside the allowed radius. Move closer to continue.');
        try { setRouteLine(await getRoute(me, selected)); } catch { setRouteLine([]); }
      } else {
        setRouteLine([]);
        setMessage('You are inside the allowed radius. You can now capture or upload proof.');
      }
    } catch (err) {
      setMessage(err.message);
    } finally { setLocating(false); }
  }
  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = stream;
      setCameraOpen(true);
      setCameraReady(false);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().then(() => setCameraReady(true)).catch(() => setCameraReady(true));
        }
      }, 50);
    } catch {
      setMessage('Camera could not open. You can still upload a file from your device.');
    }
  }
  function stopCamera() {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    setCameraOpen(false);
    setCameraReady(false);
  }
  async function capturePhoto() {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return setMessage('Camera capture is unavailable.');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    setProof({ kind: 'image', name: 'captured-photo.png', url: canvas.toDataURL('image/png'), capturedAt: utcNow(), source: 'Camera' });
    stopCamera();
  }
  async function onFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await readFileAsDataUrl(file);
    const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : 'file';
    setProof({ kind, name: file.name, url, capturedAt: utcNow(), source: 'Upload' });
  }
  function deleteOrder(id: string) { setOrders(prev => prev.filter(x => x.id !== id)); if (selected?.id === id) setScreen('list'); }
  function copyDemoLink(order: VerificationOrder) { navigator.clipboard?.writeText(`${window.location.origin}${window.location.pathname}#/app?order=${order.id}`); setMessage('Demo link copied. This frontend-only version is best for same-browser showcasing.'); }

  useEffect(() => {
    const match = window.location.hash.match(/order=([A-Za-z0-9_-]+)/);
    if (match) {
      const found = orders.find(x => x.id === match[1]);
      if (found) { setSelected(found); setScreen('detail'); }
    }
  }, [orders]);

  return (
    <main className="page-wrap container-fluid rf-container app-page">
      <section className="app-header-row">
        <div>
          <div className="eyebrow"><MapPinned size={14}/> INTERACTIVE PRODUCT DEMO</div>
          <h1>Location verification workspace</h1>
          <p>Create a location, verify your reported position, and capture proof when inside its allowed radius.</p>
        </div>
        <a href="#/" className="btn ghost"><ArrowLeft size={17}/> Back to landing</a>
      </section>
      <PermissionNote />
      {message && <div className="alert-bar">{message}</div>}
      {screen === 'list' && (
        <section>
          <div className="list-topbar"><h2>Verification locations</h2><button className="btn primary" onClick={openCreate}><MapPin size={18}/> New location</button></div>
          {orders.length === 0 ? <div className="empty-box card-dark"><h3>No orders yet</h3><p>Create your first delivery point or service point to start the demo.</p></div> :
          <div className="order-grid row g-3">{orders.map(order => <div className="col-12 col-md-6 col-xl-4" key={order.id}><div className="order-card card-dark"><h3>{order.name}</h3><p>{fmt(order.lat)}, {fmt(order.lng)}</p><div className="chip-row"><span>{order.radius}m radius</span><span>{order.createdAt}</span></div><div className="card-actions"><button className="btn small primary" onClick={() => openOrder(order)}>Open</button><button className="btn small ghost" onClick={() => copyDemoLink(order)}><Copy size={14}/> Copy link</button><button className="btn small danger" onClick={() => deleteOrder(order.id)}>Delete</button></div></div></div>)}</div>}
        </section>
      )}
      {screen === 'create' && (
        <section className="create-layout row g-4">
          <div className="form-panel card-dark col-12 col-lg-4">
            <button className="back-link" onClick={() => setScreen('list')}><ArrowLeft size={16}/> Back to list</button>
            <h2>Set up verification location</h2>
            <label>Location name</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Grocery delivery point" />
            <label>Radius: <strong>{radius} meters</strong></label>
            <input type="range" min="10" max="200" step="5" value={radius} onChange={e => setRadius(Number(e.target.value))} />
            <label htmlFor="address-lookup">Delivery address</label>
            <div className="search-bar"><Search size={18}/><input id="address-lookup" type="search" autoComplete="street-address" value={search} onChange={e => {setSearch(e.target.value);setAddress('');}} placeholder="Search street, area, city…" aria-controls="location-results" aria-expanded={results.length>0}/>{searching&&<span className="search-loader">Searching…</span>}</div>
            <small className="search-hint">Suggestions appear automatically after typing at least 3 characters.</small>
            {results.length>0&&<div className="search-results" id="location-results" role="listbox">{results.map((r,i)=><button type="button" role="option" aria-selected={false} key={i} onClick={()=>chooseSearchPlace(r)}><MapPin size={15}/><span>{r.label}</span></button>)}</div>}
            <div className="location-divider">or use your device location</div>
            <button className="btn ghost full" onClick={useCurrentForPin} disabled={locationLoading}><LocateFixed size={16}/>{locationLoading?'Getting location…':'Allow location & use my position'}</button>
            <div className={'coord-box '+(pin?'selected':'')}><MapPin size={17}/><span>{pin?(address||'Map-selected location'):'No destination selected yet. Search an address or allow location access.'}</span></div>
            <button className="btn primary full" onClick={saveOrder} disabled={!pin}><CheckCircle2 size={17}/> Save location</button>
          </div>
          {pin?<MapPicker key="location-picker" value={pin} onChange={mapPinChanged} radius={radius}/>:<div className="map-location-gate card-dark"><div><MapPinned size={43}/><h3>Choose your delivery location</h3><p>The map will load after you select an address or grant location access. No default coordinates are used.</p><button type="button" className="btn primary" onClick={useCurrentForPin} disabled={locationLoading}><LocateFixed size={16}/>{locationLoading?'Locating…':'Use my current location'}</button></div></div>}
        </section>
      )}
      {screen === 'detail' && selected && (
        <section className="detail-layout row g-4">
          <div className="detail-main col-12 col-lg-8">
            <div className="detail-top"><button className="back-link" onClick={() => setScreen('list')}><ArrowLeft size={16}/> Back to list</button><div className="tag-line"><span>{selected.radius}m radius</span><span>{selected.name}</span></div></div>
            <VerificationMap order={selected} current={current} routeLine={routeLine} />
            <div className="status-panels">
              <div className={`status-card ${current ? (inside ? 'good' : 'bad') : ''}`}><strong>{current ? (inside ? 'Inside radius' : 'Outside radius') : 'Location not checked'}</strong><span>{current ? `Distance: ${Math.round(distanceMeters)}m` : 'Click “Check my location” to validate.'}</span></div>
              <div className="status-card"><strong>Current proof rule</strong><span>Allow photo or file only when the current point is inside the selected radius.</span></div>
            </div>
            <div className="action-row"><button className="btn primary" onClick={checkLocation} disabled={locating}>{locating ? 'Checking...' : <><LocateFixed size={17}/> Check my location</>}</button><button className="btn ghost" onClick={() => copyDemoLink(selected)}><Copy size={16}/> Copy demo link</button></div>
            <div className="proof-panel card-dark">
              <h3>Capture location proof</h3>
              <p>Use the current location check first. This demo shows proof locally and does not save files to a server.</p>
              <div className="proof-actions"><button className="btn ghost" onClick={startCamera} disabled={!inside}><Camera size={17}/> Capture photo</button><button className="btn ghost" onClick={() => fileRef.current?.click()} disabled={!inside}><Upload size={17}/> Upload file</button><input ref={fileRef} type="file" accept="image/*,video/*,.pdf" hidden onChange={onFilePick} /></div>
              {!inside && <div className="mini-note warn"><XCircle size={15}/> Proof buttons stay disabled until you are inside the allowed radius.</div>}
              {cameraOpen && <div className="camera-box"><video ref={videoRef} autoPlay playsInline muted /><div className="camera-tools"><button className="btn primary small" onClick={capturePhoto} disabled={!cameraReady}><Camera size={15}/> Capture</button><button className="btn ghost small" onClick={stopCamera}>Close</button></div></div>}
              {proof && <div className="proof-preview card-dim"><div className="proof-meta"><span><MapPin size={14}/> {current ? `${fmt(current.lat)}, ${fmt(current.lng)}` : 'Location not checked'}</span><span><Clock3 size={14}/> {proof.capturedAt}</span><span>{proof.source}</span></div>{proof.kind === 'image' ? <img src={proof.url} alt="Proof preview"/> : proof.kind === 'video' ? <video src={proof.url} controls/> : <div className="file-preview"><FileTile name={proof.name}/></div>}</div>}
            </div>
          </div>
          <aside className="detail-side card-dark col-12 col-lg-4">
            <h3>Verification rules</h3>
            <ul className="bullets compact">
              <li>Prevent proof uploads from the wrong location.</li>
              <li>Show a route when the person is outside the selected zone.</li>
              <li>Pitch a clean geo-fencing product idea without backend complexity.</li>
            </ul>
            <div className="contact-mini">
              <h4>Need custom help?</h4>
              <a href={`mailto:${BRAND.email}`}><Mail size={15}/> {BRAND.email}</a>
              <a href={`tel:${BRAND.phone}`}><Phone size={15}/> {BRAND.phone}</a>
            </div>
          </aside>
        </section>
      )}
    </main>
  );
}

function FileTile({ name }) {
  return <div className="file-tile"><Upload size={22}/><div><strong>{name}</strong><span>Preview not embedded for this file type in frontend-only mode.</span></div></div>;
}

function Footer() {
  return (
    <footer className="site-footer container-fluid rf-container">
      <div>
        <a href="#/" className="brand small"><img src="/assets/radiusflow-mark.svg" alt="RadiusFlow"/><span>RadiusFlow</span></a>
        <p>Frontend-only geofencing demo for quick product showcasing, consulting, and concept validation.</p>
      </div>
      <div className="footer-links">
        <a href={BRAND.github} target="_blank" rel="noreferrer">GitHub</a>
        <a href={`mailto:${BRAND.email}`}>Email</a>
        <a href={BRAND.coffee} target="_blank" rel="noreferrer">Buy me a coffee</a>
      </div>
    </footer>
  );
}

function Router() {
  usePreventBrowserSave();
  const [route] = useHashRoute();
  const path = route.replace(/^#/, '') || '/';
  let page = <LandingPage />;
  if (path.startsWith('/about')) page = <AboutPage />;
  else if (path.startsWith('/how-it-works')) page = <HowItWorksPage />;
  else if (path.startsWith('/contact')) page = <ContactPage />;
  else if (path.startsWith('/dispatch')) page = <LiveDispatch />;
  else if (path.startsWith('/app')) page = <AppDemo />;
  return <div className="site-shell"><Header />{page}<Footer /></div>;
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('RadiusFlow root element not found');
createRoot(rootElement).render(<Router />);
