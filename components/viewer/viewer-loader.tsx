'use client';
import dynamic from 'next/dynamic';
import {Box} from 'lucide-react';
import type {Property} from '@/types/property';
const Viewer=dynamic(()=>import('./three-d-viewer'),{ssr:false,loading:()=> <div className="viewer-loading"><Box className="loading-icon"/><p>Preparing your perspective…</p></div>});
export function ViewerLoader({property}:{property:Property}){return <Viewer property={property}/>}
