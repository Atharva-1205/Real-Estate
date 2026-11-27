import catalogue from './catalogue.json';
import type {Property} from '@/types/property';
const photos:Record<string,string> = {'Apartments':'interior','Independent houses':'house','Bungalows':'house','Villas':'villa','Farmhouses':'farmhouse'};
export const properties:Property[] = catalogue.map((p,i)=>({...p, ...(p.slug==='three-storey-house'?{modelUrl:'/models/three-storey-house/discover_estates_premium.glb'}:{}), thumbnailUrl:`/images/${photos[p.category] || 'house'}.jpg`,defaultCameraPosition:[16,16,18] as [number,number,number], availableViewingModes:['dollhouse','walk','plan'],description:p.description || 'Thoughtfully planned spaces, considered proportions, and room for everyday life.'})) as Property[];
export const categories = ['Apartments','Independent houses','Bungalows','Villas','Farmhouses'];
export const featured = [properties[2],properties[8],properties[14]];
