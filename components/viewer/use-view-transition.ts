'use client';
import {useCallback,useEffect,useRef,useState} from 'react';

// A fade-through avoids flying the camera through walls between disconnected rooms.
// Reveal only after the new camera has rendered, including on slower mobile GPUs.
export function useViewTransition(){
  const [covered,setCovered]=useState(false);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const pending=useRef(false);
  const transition=useCallback((update:()=>void)=>{
    if(timer.current)clearTimeout(timer.current);
    pending.current=false;setCovered(true);
    timer.current=setTimeout(()=>{pending.current=true;update();},matchMedia('(prefers-reduced-motion: reduce)').matches?0:220);
  },[]);
  const ready=useCallback(()=>{if(pending.current){pending.current=false;setCovered(false);}},[]);
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
  return {covered,transition,ready};
}
