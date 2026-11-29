'use client';
import {Component,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {Canvas} from '@react-three/fiber';
import {useProgress} from '@react-three/drei';
import {Box,Footprints,Scan,Maximize,Minimize,RotateCcw,Info,ChevronUp,ChevronDown,ChevronLeft,ChevronRight,Layers,DoorOpen} from 'lucide-react';
import type {Property,Plan,Room,ViewingMode} from '@/types/property';
import {doorKey} from '@/lib/doors.mjs';
import {Scene,type Movement} from './scene';
import {useViewTransition} from './use-view-transition';
class ViewerBoundary extends Component<{children:React.ReactNode;fallback:React.ReactNode},{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return{failed:true}}render(){return this.state.failed?this.props.fallback:this.props.children}}
function ModelProgress(){const{active,progress}=useProgress();return active?<div className="model-progress" role="status">Loading model {Math.round(progress)}%</div>:null}
export default function ThreeDViewer({property:p}:{property:Property}){
  const[plan,setPlan]=useState<Plan|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
  const[mode,setMode]=useState<ViewingMode>(p.availableViewingModes.includes('walk')?'walk':p.availableViewingModes[0]),[floorIndex,setFloorIndex]=useState(0),[room,setRoom]=useState<Room|null>(null),[reset,setReset]=useState(0);
  const[showRoof,setShowRoof]=useState(false);
  const[premiumDpr,setPremiumDpr]=useState(.9);
  const[expanded,setExpanded]=useState(false),[allFloors,setAllFloors]=useState(false),[showDoors,setShowDoors]=useState(false);
  const[targets,setTargets]=useState<Record<string,boolean>>({}),[nearby,setNearby]=useState<string|null>(null),[mobile,setMobile]=useState(false);
  const[exploring,setExploring]=useState(false),[help,setHelp]=useState(false);
  const{covered,transition,ready}=useViewTransition();
  const motion=useRef<Record<string,number>>({}),container=useRef<HTMLDivElement>(null),movement=useRef<Movement>({forward:false,back:false,left:false,right:false});
  const toggle=useCallback((key:string)=>setTargets(t=>({...t,[key]:!t[key]})),[]);
  useEffect(()=>setMobile(matchMedia('(pointer:coarse)').matches),[]);
  useEffect(()=>{
    const controller=new AbortController();setPlan(null);setError('');setFloorIndex(0);setRoom(null);setNearby(null);setTargets({});motion.current={};setAllFloors(false);
    fetch(p.planUrl,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('The design could not be loaded.');return r.json()}).then(data=>{if(!data.floors?.length)throw Error('This design has no floors.');setPlan(data);setRoom(data.floors[0].rooms.find((r:Room)=>/living|lounge|salon/i.test(r.name))||data.floors[0].rooms[0])}).catch(e=>{if(e.name!=='AbortError')setError(e.message)});
    return()=>controller.abort();
  },[p.planUrl,attempt]);
  const enterButton=useRef<HTMLButtonElement>(null);
  const exitFullscreen=useCallback(async()=>{
    if(document.fullscreenElement===container.current)await document.exitFullscreen();
    setExpanded(false);
  },[]);
  useEffect(()=>{
    const changed=()=>setExpanded(document.fullscreenElement===container.current);
    document.addEventListener('fullscreenchange',changed);
    return ()=>document.removeEventListener('fullscreenchange',changed);
  },[]);
  useEffect(()=>{
    if(!expanded)return;
    const old=document.body.style.overflow;
    document.body.style.overflow='hidden';
    container.current?.querySelector('canvas')?.focus({preventScroll:true});
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')void exitFullscreen();};
    window.addEventListener('keydown',escape);
    return ()=>{
      document.body.style.overflow=old;
      window.removeEventListener('keydown',escape);
      enterButton.current?.focus({preventScroll:true});
    };
  },[expanded,exitFullscreen]);
  const enterFullscreen=()=>{
    setExpanded(true);
    // Fixed-position mode also works on browsers without element fullscreen.
    container.current?.requestFullscreen?.().catch(()=>{});
  };
  const navigate=(r:Room)=>transition(()=>{setAllFloors(false);setShowDoors(false);setNearby(null);setExploring(false);setRoom(r);setMode('walk');setReset(v=>v+1)});
  const changeMode=(m:ViewingMode)=>transition(()=>{setMode(m);setAllFloors(false);setNearby(null);setShowDoors(false);setExploring(false);setReset(v=>v+1)});
  const floor=plan?.floors[floorIndex],doors=floor?.doors?.filter(d=>d.kind!=='open')||[],nearDoor=doors.find(d=>doorKey(floorIndex,d.id)===nearby);
  const fallback=<div className="viewer-error"><Box/><h3>The 3D view couldn’t load.</h3><p>WebGL may be unavailable, or the model could not be loaded. You can still explore the original drawing.</p><a className="button" href={p.previewUrl} target="_blank" rel="noreferrer">Open floor plan</a><button className="reset-link" onClick={()=>{setAttempt(a=>a+1);setReset(r=>r+1)}}>Retry viewer</button></div>;
  return <div ref={container} className={`viewer-shell ${expanded?'expanded':''}`} id="tour">
    {!expanded&&<><div className="viewer-heading"><div><strong>{p.name}</strong><span>{p.location}</span></div><button aria-label="Viewing help" aria-expanded={help} onClick={()=>setHelp(v=>!v)}><Info size={18}/></button></div>
    <div className="viewer-toolbar"><div className="viewer-modes" role="group" aria-label="Viewing mode">{([['walk','Walkthrough',Footprints],['dollhouse','Dollhouse',Box],['plan','Floor plan',Scan]] as const).filter(([m])=>p.availableViewingModes.includes(m)).map(([m,label,Icon])=><button key={m} aria-pressed={mode===m} className={mode===m?'active':''} onClick={()=>changeMode(m)}><Icon size={17}/><span>{label}</span></button>)}</div><div className="viewer-actions">{p.modelUrl&&mode==='dollhouse'&&<button aria-pressed={showRoof} onClick={()=>{setShowRoof(v=>!v);setAllFloors(true);setReset(v=>v+1)}}>{showRoof?'Hide roof':'Show roof'}</button>}<button title="Reset camera" aria-label="Reset camera" onClick={()=>transition(()=>{setExploring(false);setReset(v=>v+1)})}><RotateCcw size={18}/></button><button ref={enterButton} title="Enter fullscreen" aria-label="Enter fullscreen" onClick={enterFullscreen}><Maximize size={18}/></button></div></div></>}
    {expanded&&<button className="exit-fullscreen" title="Exit fullscreen (Esc)" aria-label="Exit fullscreen" onClick={exitFullscreen}><Minimize size={20} aria-hidden="true"/></button>}
    <div className={`viewer-stage ${covered?'changing-view':''}`} aria-busy={covered}>
      {error?<div className="viewer-error"><h3>{error}</h3><button className="button" onClick={()=>setAttempt(v=>v+1)}>Try again</button></div>:!plan||!floor?<div className="viewer-loading"><Box className="loading-icon"/><p>Building your perspective…</p></div>:<ViewerBoundary key={`${p.slug}-${attempt}`} fallback={fallback}><Canvas shadows dpr={p.modelUrl?premiumDpr:[.75,mobile?1.25:1.5]} gl={{antialias:!mobile&&!p.modelUrl,powerPreference:'high-performance'}} fallback={fallback}><Suspense fallback={null}><Scene showRoomMarkers={!expanded} onResolution={setPremiumDpr} showRoof={showRoof} onLevel={setFloorIndex} floor={floor} floors={plan.floors} floorIndex={floorIndex} allFloors={allFloors} mode={mode} room={room} reset={reset} onRoom={navigate} movement={movement} modelUrl={p.modelUrl} defaultPosition={p.defaultCameraPosition} category={p.category} targets={targets} motion={motion} onToggle={toggle} onNearby={setNearby} exploring={exploring||expanded} onReady={ready}/></Suspense></Canvas></ViewerBoundary>}
      <div className="view-curtain" aria-hidden="true"/>{!expanded&&<><ModelProgress/>{p.modelKind==='illustrative'&&<div className="viewer-label">Illustrative layout · see original DXF plans</div>}{help&&<div className="viewer-help"><strong>A considered view of every room</strong><p>In floor plan view, select a room for a guided view. Drag to look around. Choose Explore freely to walk using arrow keys or WASD; on touch screens, use the movement controls. In fullscreen on touch screens, drag on the left to walk and on the right to look. Select nearby doors and bedside lamps to use them.</p><p>Dollhouse: drag to orbit. Floor plan: select a room to step inside. Pinch or scroll to zoom.</p><p>{p.modelKind==='plan'?'Furnished visualization based on the supplied design plan.':'Illustrative interiors; consult the supplied DXF for the actual design.'}</p></div>}
      {mode==='dollhouse'&&p.floorCount>1&&<button className="all-floors" aria-pressed={allFloors} onClick={()=>transition(()=>{setAllFloors(!allFloors);setReset(v=>v+1)})}><Layers size={16}/>{allFloors?'Show selected floor':'Show all floors'}</button>}
      {mode!=='walk'&&doors.length>0&&<div className="door-controls"><button aria-expanded={showDoors} onClick={()=>setShowDoors(v=>!v)}><DoorOpen size={16}/>Doors</button>{showDoors&&<div className="door-list" aria-label="Door controls">{doors.map(d=>{const key=doorKey(floorIndex,d.id);return <button key={key} data-door-key={key} aria-pressed={!!targets[key]} onClick={()=>toggle(key)}>{d.label}<span>{targets[key]?'Close':'Open'}</span></button>})}</div>}</div>}
      {mode==='walk'&&<>{nearDoor&&nearby&&<button className="door-interact" onClick={()=>toggle(nearby)}><DoorOpen size={18}/>{targets[nearby]?'Close':'Open'} {nearDoor.label}</button>}{exploring&&mobile&&<div className="movement-pad" aria-label="Touch movement controls">{([['forward',ChevronUp],['left',ChevronLeft],['back',ChevronDown],['right',ChevronRight]] as const).map(([direction,Icon])=><button className={direction} key={direction} aria-label={`Move ${direction}`} onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);movement.current[direction]=true}} onPointerUp={()=>movement.current[direction]=false} onPointerCancel={()=>movement.current[direction]=false} onLostPointerCapture={()=>movement.current[direction]=false}><Icon/></button>)}</div>}</>}
      </>}
    </div>
    {!expanded&&<div className="viewer-bottom"><div className="tour-caption"><span>{mode==='walk'?(exploring?'Free exploration':'Guided walkthrough'):mode==='plan'?'Select a room to step inside':'An overview of the space'}</span>{mode==='walk'&&<button className="explore-toggle" aria-pressed={exploring} onClick={()=>{setExploring(v=>!v);Object.keys(movement.current).forEach(k=>movement.current[k as keyof Movement]=false)}}>{exploring?'Return to guided view':'Explore freely'}</button>}</div></div>}
  </div>;
}
