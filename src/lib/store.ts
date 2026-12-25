import {create} from 'zustand'; type S={selected:string|null,setSelected:(x:string|null)=>void}; export const useStore=create<S>(set=>({selected:null,setSelected:selected=>set({selected})}));
