'use client';
// Interactive 3D IFC viewer (Three.js): orbit drag, wheel zoom, click-select.
// Element placement/extrusion boxes coloured by IFC type; full B-rep via web-ifc is integration point.
import {useEffect,useRef} from 'react';
import * as THREE from 'three';
const COLORS:any={IfcWall:0xd9c7a7,IfcSlab:0x9db8d2,IfcColumn:0xb08968,IfcBeam:0x7f9c96,IfcDoor:0xc1666b,IfcWindow:0x6ec1e4,IfcStair:0xa3b18a,IfcRoof:0x8d6e63,wall:0xd9c7a7,slab:0x9db8d2,column:0xb08968,beam:0x7f9c96,door:0xc1666b,window:0x6ec1e4,floor:0xa3b18a};
export default function IfcViewer({elements=[],selectedId,onSelect,moveMode=false,onMove}:{elements?:any[],selectedId?:string,onSelect?:(e:any)=>void,moveMode?:boolean,onMove?:(e:any,x:number,z:number)=>void}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{const el=ref.current;if(!el)return;el.innerHTML='';
  const W=el.clientWidth||760,H=430;
  const scene=new THREE.Scene();scene.background=new THREE.Color(0xeef2f5);
  const cam=new THREE.PerspectiveCamera(45,W/H,0.1,1000);
  let theta=0.7,phi=1.0,radius=22;const target=new THREE.Vector3(4,1.5,2);
  const place=()=>{cam.position.set(target.x+radius*Math.sin(phi)*Math.sin(theta),target.y+radius*Math.cos(phi),target.z+radius*Math.sin(phi)*Math.cos(theta));cam.lookAt(target)};place();
  const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(W,H);el.appendChild(renderer.domElement);
  scene.add(new THREE.AmbientLight(0xffffff,0.9));
  const sun=new THREE.DirectionalLight(0xffffff,1.6);sun.position.set(10,18,8);scene.add(sun);
  scene.add(new THREE.GridHelper(24,24,0xb0bec5,0xcfd8dc));
  const meshes:any[]=[];
  elements.forEach((e,i)=>{const w=e.w||(e.type==='IfcSlab'?10:e.type==='IfcWall'?5:0.4),h=e.h||(e.type==='IfcSlab'?0.2:3),d=e.d||(e.type==='IfcSlab'?8:e.type==='IfcWall'?0.23:0.4);
   const sel=(e.globalId||e.id)===selectedId;
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color:sel?0xff9800:(COLORS[e.type]||0x9db8d2),transparent:e.type==='IfcWindow'||e.type==='window',opacity:(e.type==='IfcWindow'||e.type==='window')?0.55:1}));
   mesh.position.set(e.x??(i%5)*2.2,(e.y??0)+h/2,e.z??Math.floor(i/5)*2.2);mesh.rotation.y=-((e.rot||0)*Math.PI/180);mesh.userData=e;scene.add(mesh);meshes.push(mesh);
   const edges=new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry),new THREE.LineBasicMaterial({color:sel?0xff5722:0x455a64}));edges.position.copy(mesh.position);edges.rotation.copy(mesh.rotation);scene.add(edges)});
  const draw=()=>renderer.render(scene,cam);draw();
  let drag:any=null,moved=false;let moveDrag:any=null;
  const groundPoint=(ev:PointerEvent)=>{const r=renderer.domElement.getBoundingClientRect();const mouse=new THREE.Vector2(((ev.clientX-r.left)/r.width)*2-1,-((ev.clientY-r.top)/r.height)*2+1);const rc=new THREE.Raycaster();rc.setFromCamera(mouse,cam);const t=-rc.ray.origin.y/rc.ray.direction.y;return rc.ray.origin.clone().add(rc.ray.direction.clone().multiplyScalar(t))};
  const down=(ev:PointerEvent)=>{drag={x:ev.clientX,y:ev.clientY};moved=false;
   if(moveMode&&onMove){const r=renderer.domElement.getBoundingClientRect();const mouse=new THREE.Vector2(((ev.clientX-r.left)/r.width)*2-1,-((ev.clientY-r.top)/r.height)*2+1);const rc=new THREE.Raycaster();rc.setFromCamera(mouse,cam);const hit=rc.intersectObjects(meshes)[0];
    if(hit){const g=groundPoint(ev);moveDrag={el:hit.object.userData,offX:(hit.object.userData.x??0)-g.x,offZ:(hit.object.userData.z??0)-g.z};if(onSelect)onSelect(hit.object.userData)}}};
  const move=(ev:PointerEvent)=>{if(moveDrag&&onMove){const g=groundPoint(ev);moved=true;onMove(moveDrag.el,Math.round((g.x+moveDrag.offX)/0.05)*0.05,Math.round((g.z+moveDrag.offZ)/0.05)*0.05);return}
   if(!drag)return;const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>3)moved=true;theta-=dx*0.008;phi=Math.min(1.45,Math.max(0.15,phi-dy*0.008));drag={x:ev.clientX,y:ev.clientY};place();draw()};
  const up=(ev:PointerEvent)=>{moveDrag=null;if(drag&&!moved&&onSelect){const r=renderer.domElement.getBoundingClientRect();const mouse=new THREE.Vector2(((ev.clientX-r.left)/r.width)*2-1,-((ev.clientY-r.top)/r.height)*2+1);const rc=new THREE.Raycaster();rc.setFromCamera(mouse,cam);const hit=rc.intersectObjects(meshes)[0];if(hit)onSelect(hit.object.userData)}drag=null};
  const wheel=(ev:WheelEvent)=>{ev.preventDefault();radius=Math.min(60,Math.max(6,radius+ev.deltaY*0.02));place();draw()};
  const c=renderer.domElement;c.style.cursor=moveMode?'move':'grab';c.style.touchAction='none';
  c.addEventListener('pointerdown',down);window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);c.addEventListener('wheel',wheel,{passive:false});
  return()=>{c.removeEventListener('pointerdown',down);window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);c.removeEventListener('wheel',wheel);renderer.dispose();el.innerHTML=''};
 },[elements,selectedId,moveMode]);
 return <div ref={ref} aria-label="Interactive 3D IFC viewer - drag to orbit, wheel to zoom, click element" style={{width:'100%',minHeight:430}}/>;
}
