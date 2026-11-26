export type ViewingMode = 'dollhouse' | 'walk' | 'plan';
export type Property = { slug:string; name:string; category:string; configuration:string; bedrooms:number; bathrooms:number; area:number; floorCount:number; location:string; description:string; modelKind:'plan'|'illustrative'; planUrl:string; previewUrl:string; sourceFiles:{name:string;url:string}[]; thumbnailUrl:string; modelUrl?:string; defaultCameraPosition:[number,number,number]; availableViewingModes:ViewingMode[]; roomMetadata?:{id:string;name:string;floor:number;x:number;z:number}[] };
export type Wall = {x:number;z:number;length:number;angle:number;thickness:number;height:number;y:number};
export type Room = {id:string;name:string;x:number;z:number};
export type Furniture = {item:string;x:number;z:number;width:number;length:number;height:number;rotation:number};
export type Floor = {name:string;height:number;walls:Wall[];rooms:Room[];furniture:Furniture[];bounds:{minX:number;maxX:number;minZ:number;maxZ:number}};
export type Plan = {floors:Floor[]};
