export function filterProperties(properties, filters) {
 const q=(filters.search||'').trim().toLowerCase();
 return properties.filter(p=>(!q||`${p.name} ${p.category} ${p.configuration} ${p.description}`.toLowerCase().includes(q))&&(!filters.category||p.category===filters.category)&&(!filters.configuration||p.configuration===filters.configuration)&&(!filters.floors||p.floorCount===Number(filters.floors))&&(!filters.area||(filters.area==='compact'?p.area<1000:filters.area==='medium'?p.area>=1000&&p.area<=2500:p.area>2500))&&(!filters.location||p.location===filters.location)).sort((a,b)=>filters.sort==='area-asc'?a.area-b.area:filters.sort==='area-desc'?b.area-a.area:filters.sort==='name'?a.name.localeCompare(b.name):0);
}
