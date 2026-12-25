'use client';
// Interactive 3D IFC viewer shell (Three.js). Renders element placement/extrusion
// boxes; full B-rep tessellation via web-ifc is the integration point.
import {useEffect,useRef} from 'react'; import * as THREE from 'three';
export default function IfcViewer({elements=[]}:{elements?:any[]}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!ref.current)return;const scene=new THREE.Scene();const cam=new THREE.PerspectiveCamera(45,1.6,0.1,1000);cam.position.set(8,8,10);cam.lookAt(0,0,0);
 const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(640,400);ref.current.appendChild(renderer.domElement);
 elements.forEach((e,i)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(e.w||1,e.h||3,e.d||0.3),new THREE.MeshStandardMaterial({color:0x9db8d2}));mesh.position.set(e.x??i*1.5,(e.h||3)/2,e.z??0);scene.add(mesh)});
 scene.add(new THREE.AmbientLight(0xffffff,1));renderer.render(scene,cam);
 return()=>{renderer.dispose();ref.current?.removeChild(renderer.domElement)}},[elements]);
 return <div ref={ref} aria-label="3D IFC viewer"/>}
